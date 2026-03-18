/* global Module, Log, config, moment */

Module.register("MMM-NextFixture", {
	defaults: {
		// Team IDs from thesportsdb.com (e.g. 133602 = Liverpool, 133604 = Chelsea, 134193 = CF America)
		teams: [134193, 133604, 133739],
		updateInterval: 10 * 60 * 1000, // 10 minutes
		apiKey: "", // Leave empty for free key (123). Set for premium.
		maxFixtures: 15,
		showLeague: true,
		showVenue: false,
		dateFormat: "ddd D MMM",
		displayFormat: "rotate", // rotate or list
		timeFormat: "HH:mm",
		showTeamBadges: true,
		initialLoadDelay: 1500 // ms before first fetch (lets socket connect)
	},

	getStyles () {
		return ["MMM-NextFixture.css"];
	},

	getScripts () {
		return ["moment.js"];
	},

	start () {
		Log.info(`Starting module: ${this.name}`);
		moment.locale(config.language || "en");
		this.fixtures = [];
		this.error = null;
		this.fetchedOnce = false;
		const delay = this.config.initialLoadDelay || 0;
		setTimeout(() => {
			this.sendSocketNotification("FETCH_FIXTURES", this.config);
		}, delay);
		this.scheduleRefresh();
	},

	socketNotificationReceived (notification, payload) {
		if (notification === "FIXTURES_RESULT") {
			this.fetchedOnce = true;
			this.fixtures = payload.fixtures || [];
			this.error = payload.error || null;
			this.updateDom(300);
		}
	},

	scheduleRefresh () {
		setInterval(() => {
			this.sendSocketNotification("FETCH_FIXTURES", this.config);
		}, this.config.updateInterval);
	},

	formatEventDate (event) {
		const raw = event.strTimestamp || `${event.dateEvent || ""}T${event.strTime || "00:00:00"}`;
		const m = moment(raw);
		if (!m.isValid()) return event.dateEvent || "";
		return m.format(this.config.dateFormat);
	},

	formatEventTime (event) {
		const raw = event.strTimestamp || `${event.dateEvent || ""}T${event.strTime || "00:00:00"}`;
		const m = moment(raw);
		if (!m.isValid()) return event.strTime || "";
		return m.format(this.config.timeFormat);
	},

	isPastEvent (event) {
		const status = (event.strStatus || "").toLowerCase();
		if (status.includes("finished") || status.includes("result") || status === "closed") {
			return true;
		}
		const raw = event.strTimestamp || (event.dateEvent && event.strTime ? `${event.dateEvent}T${event.strTime}` : "");
		if (!raw) return false;
		const m = moment(raw.replace("Z", ""));
		return m.isValid() && m.isBefore(moment());
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "mmm-nextfixture";

		if (this.error) {
			const errEl = document.createElement("div");
			errEl.className = "mmm-nextfixture-error";
			errEl.textContent = this.error;
			wrapper.appendChild(errEl);
			return wrapper;
		}

		if (!this.fixtures.length) {
			const empty = document.createElement("div");
			empty.className = "mmm-nextfixture-empty";
			empty.textContent = this.fetchedOnce ? "No fixtures" : "Loading…";
			wrapper.appendChild(empty);
			return wrapper;
		}

		const list = document.createElement("ul");
		list.className = "mmm-nextfixture-list";

		for (const event of this.fixtures) {
			const isPast = this.isPastEvent(event);
			const li = document.createElement("li");
			li.className = "mmm-nextfixture-item" + (isPast ? " mmm-nextfixture-item--past" : "");

			const left = document.createElement("div");
			left.className = "mmm-nextfixture-meta";
			if (isPast && (event.intHomeScore != null || event.intAwayScore != null)) {
				const score = `${event.intHomeScore ?? "-"} – ${event.intAwayScore ?? "-"}`;
				left.innerHTML = `<span class="mmm-nextfixture-date">${this.formatEventDate(event)}</span> <span class="mmm-nextfixture-past-label">FT</span> <span class="mmm-nextfixture-score">${score}</span>`;
			} else {
				left.innerHTML = `<span class="mmm-nextfixture-date">${this.formatEventDate(event)}</span> <span class="mmm-nextfixture-time">${this.formatEventTime(event)}</span>`;
			}
			li.appendChild(left);

			const match = document.createElement("div");
			match.className = "mmm-nextfixture-match";
			if (this.config.showTeamBadges && event.strHomeTeamBadge) {
				const homeBadge = document.createElement("img");
				homeBadge.className = "mmm-nextfixture-badge";
				homeBadge.src = event.strHomeTeamBadge;
				homeBadge.alt = event.strHomeTeam || "";
				match.appendChild(homeBadge);
			}
			const vs = document.createElement("span");
			vs.className = "mmm-nextfixture-vs";
			vs.textContent = `${event.strHomeTeam || "TBD"} vs ${event.strAwayTeam || "TBD"}`;
			match.appendChild(vs);
			if (this.config.showTeamBadges && event.strAwayTeamBadge) {
				const awayBadge = document.createElement("img");
				awayBadge.className = "mmm-nextfixture-badge";
				awayBadge.src = event.strAwayTeamBadge;
				awayBadge.alt = event.strAwayTeam || "";
				match.appendChild(awayBadge);
			}
			li.appendChild(match);

			if (this.config.showLeague && event.strLeague) {
				const league = document.createElement("div");
				league.className = "mmm-nextfixture-league";
				league.textContent = event.strLeague;
				li.appendChild(league);
			}
			if (this.config.showVenue && event.strVenue) {
				const venue = document.createElement("div");
				venue.className = "mmm-nextfixture-venue";
				venue.textContent = event.strVenue;
				li.appendChild(venue);
			}
			list.appendChild(li);
		}
		wrapper.appendChild(list);
		return wrapper;
	}
});
