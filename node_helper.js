const NodeHelper = require("node_helper");
const Log = require("logger");
const https = require("https");

const BASE_URL = "www.thesportsdb.com";
const FREE_API_KEY = "123";

module.exports = NodeHelper.create({
	start () {
		Log.log(`Starting node helper for: ${this.name}`);
	},

	socketNotificationReceived (notification, payload) {
		if (notification === "FETCH_FIXTURES") {
			this.fetchFixtures(payload);
		}
	},

	/**
	 * Fetch next fixtures for all configured teams from TheSportsDB API.
	 * Uses eventsnext.php?id={teamId}. Free tier: 30 req/min, 1 team per request limit for next events.
	 * @param {object} config - { teams: number[], apiKey?: string, updateInterval?: number, maxFixtures?: number }
	 */
	async fetchFixtures (config) {
		const apiKey = config.apiKey || FREE_API_KEY;
		const teamIds = Array.isArray(config.teams) ? config.teams : [];
		const maxFixtures = config.maxFixtures || 15;

		if (teamIds.length === 0) {
			this.sendSocketNotification("FIXTURES_RESULT", { fixtures: [], error: null });
			return;
		}

		const allEvents = [];
		let lastError = null;

		for (const teamId of teamIds) {
			try {
				const events = await this.fetchTeamNextEvents(apiKey, teamId);
				if (events && events.length) {
					allEvents.push(...events);
				} else {
					Log.log(`${this.name}: No events for team ${teamId}`);
				}
			} catch (err) {
				Log.error(`${this.name}: Error fetching team ${teamId}:`, err.message);
				lastError = err.message;
			}
			// Small delay to avoid rate limit (free: 30/min)
			await this.delay(250);
		}

		// Deduplicate by idEvent and sort by date
		const byId = new Map();
		for (const e of allEvents) {
			if (!byId.has(e.idEvent)) {
				byId.set(e.idEvent, e);
			}
		}
		const sorted = Array.from(byId.values()).sort((a, b) => {
			const ta = this.getEventStartMs(a);
			const tb = this.getEventStartMs(b);
			if (ta !== tb) return ta - tb;
			return String(a.idEvent || "").localeCompare(String(b.idEvent || ""));
		});

		const fixtures = sorted.slice(0, maxFixtures);
		Log.log(`${this.name}: Sending ${fixtures.length} fixture(s)`);
		this.sendSocketNotification("FIXTURES_RESULT", { fixtures, error: lastError });
	},

	/**
	 * Convert event start time to epoch ms.
	 * TheSportsDB commonly returns `strTimestamp` in UTC (ISO w/ Z) and `strTime` in UTC.
	 */
	getEventStartMs (event) {
		// Prefer full timestamp when present
		if (event && typeof event.strTimestamp === "string" && event.strTimestamp.trim()) {
			const ms = Date.parse(event.strTimestamp);
			if (!Number.isNaN(ms)) return ms;
		}

		const date = event && typeof event.dateEvent === "string" ? event.dateEvent.trim() : "";
		if (!date) return Number.POSITIVE_INFINITY;

		const time = event && typeof event.strTime === "string" && event.strTime.trim()
			? event.strTime.trim()
			: "00:00:00";

		// Treat `dateEvent` + `strTime` as UTC unless it already includes an offset.
		const hasOffset = /([zZ]|[+-]\d{2}:?\d{2})$/.test(time);
		const iso = hasOffset ? `${date}T${time}` : `${date}T${time}Z`;
		const ms = Date.parse(iso);
		return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
	},

	/**
	 * Request next events for one team.
	 * @param {string} apiKey - TheSportsDB API key (123 for free)
	 * @param {number|string} teamId - Team ID
	 * @returns {Promise<object[]>} - Array of event objects
	 */
	fetchTeamNextEvents (apiKey, teamId) {
		return new Promise((resolve, reject) => {
			const path = `/api/v1/json/${apiKey}/eventsnext.php?id=${encodeURIComponent(teamId)}`;
			const options = {
				hostname: BASE_URL,
				path,
				method: "GET"
			};

			const req = https.request(options, (res) => {
				let data = "";
				res.on("data", (chunk) => { data += chunk; });
				res.on("end", () => {
					try {
						const json = JSON.parse(data);
						const events = json.events || [];
						resolve(events);
					} catch (e) {
						reject(new Error("Invalid API response"));
					}
				});
			});

			req.on("error", reject);
			req.setTimeout(10000, () => {
				req.destroy();
				reject(new Error("Request timeout"));
			});
			req.end();
		});
	},

	delay (ms) {
		return new Promise((resolve) => setTimeout(resolve, ms));
	}
});
