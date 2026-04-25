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
		rotationTime: 5000 * 6, // ms for rotation
		rotationFadeDuration: 0, // 0 = auto (based on rotationTime)
		timeFormat: "HH:mm",
		showTeamBadges: true,
		initialLoadDelay: 1500, // ms before first fetch (lets socket connect)

		// Optional: constrain the module width (e.g. "320px", "18rem")
		widgetWidth: null,
		// Optional: cap the module width (e.g. "380px"); useful if you want it responsive up to a max
		widgetMaxWidth: null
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

		// Rotation state (client-side only; node_helper polling happens via updateInterval)
		this.activeFixtureIndex = 0;
		this.prevFixtureIndex = null;
		this.rotationTransition = false;
		this._rotationTimer = null;
		const rd = Number(this.config.rotationFadeDuration) || 0;
		this.rotationFadeDuration = rd > 0 ? rd : Math.min(800, Math.max(250, Math.floor(this.config.rotationTime / 3)));

		const delay = this.config.initialLoadDelay || 0;
		setTimeout(() => {
			this.sendSocketNotification("FETCH_FIXTURES", this.config);
		}, delay);
		this.scheduleRefresh();
		this.scheduleRotation();
	},

	socketNotificationReceived (notification, payload) {
		if (notification === "FIXTURES_RESULT") {
			this.fetchedOnce = true;
			this.fixtures = payload.fixtures || [];
			this.error = payload.error || null;
			if (this.activeFixtureIndex >= this.fixtures.length) {
				this.activeFixtureIndex = 0;
			}
			this.prevFixtureIndex = null;
			this.rotationTransition = false;
			this.updateDom(300);
		}
	},

	scheduleRefresh () {
		setInterval(() => {
			this.sendSocketNotification("FETCH_FIXTURES", this.config);
		}, this.config.updateInterval);
	},

	getEventMoment (event) {
		const raw = event.strTimestamp || `${event.dateEvent || ""}T${event.strTime || "00:00:00"}`;
		if (!raw) return moment.invalid();

		// If the string already carries timezone info (Z / +/-hh:mm), parse it and convert to local.
		// Otherwise, treat it as UTC (TheSportsDB commonly returns `strTime` as UTC) then convert.
		const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
		const m = hasZone ? moment.parseZone(raw) : moment.utc(raw);
		return m.local();
	},

	formatEventDate (event) {
		const m = this.getEventMoment(event);
		if (!m.isValid()) return event.dateEvent || "";
		return m.format(this.config.dateFormat);
	},

	formatEventTime (event) {
		const m = this.getEventMoment(event);
		if (!m.isValid()) return event.strTime || "";
		return m.format(this.config.timeFormat);
	},

	isPastEvent (event) {
		const status = (event.strStatus || "").toLowerCase();
		if (status.includes("finished") || status.includes("result") || status === "closed") {
			return true;
		}
		const m = this.getEventMoment(event);
		return m.isValid() && m.isBefore(moment());
	},

	scheduleRotation () {
		if (this.config.displayFormat !== "rotate") return;
		if (this._rotationTimer) clearInterval(this._rotationTimer);

		this._rotationTimer = setInterval(() => {
			this.rotateToNextFixture();
		}, this.config.rotationTime);
	},

	rotateToNextFixture () {
		if (this.rotationTransition) return;
		if (!this.fixtures || this.fixtures.length < 2) return;

		this.prevFixtureIndex = this.activeFixtureIndex;
		this.activeFixtureIndex = (this.activeFixtureIndex + 1) % this.fixtures.length;
		this.rotationTransition = true;

		this.updateDom(0);

		setTimeout(() => {
			this.rotationTransition = false;
			this.prevFixtureIndex = null;
			this.updateDom(0);
		}, this.rotationFadeDuration);
	},

	renderFixtureMeta (event) {
		const isPast = this.isPastEvent(event);
		if (isPast && (event.intHomeScore != null || event.intAwayScore != null)) {
			const score = `${event.intHomeScore ?? "-"} – ${event.intAwayScore ?? "-"}`;
			return `<span class="mmm-nextfixture-date">${this.formatEventDate(event)}</span> <span class="mmm-nextfixture-past-label">FT</span> <span class="mmm-nextfixture-score">${score}</span>`;
		}
		return `<span class="mmm-nextfixture-date">${this.formatEventDate(event)}</span> <span class="mmm-nextfixture-time">${this.formatEventTime(event)}</span>`;
	},

	renderRotationPane (event, paneKind) {
		const isPast = this.isPastEvent(event);

		const pane = document.createElement("div");
		pane.className = `mmm-nextfixture-rot-pane mmm-nextfixture-rot-pane--${paneKind}`;

		const meta = document.createElement("div");
		meta.className = "mmm-nextfixture-meta mmm-nextfixture-rot-meta";
		meta.innerHTML = this.renderFixtureMeta(event);
		pane.appendChild(meta);

		const match = document.createElement("div");
		match.className = "mmm-nextfixture-rot-match";

		const home = document.createElement("div");
		home.className = "mmm-nextfixture-rot-team";
		if (this.config.showTeamBadges && event.strHomeTeamBadge) {
			const homeBadge = document.createElement("img");
			homeBadge.className = "mmm-nextfixture-badge";
			homeBadge.src = event.strHomeTeamBadge;
			homeBadge.alt = event.strHomeTeam || "";
			home.appendChild(homeBadge);
		}
		const homeName = document.createElement("div");
		homeName.className = "mmm-nextfixture-rot-teamname";
		homeName.textContent = event.strHomeTeam || "TBD";
		home.appendChild(homeName);

		const vs = document.createElement("div");
		vs.className = "mmm-nextfixture-rot-vs";
		vs.textContent = "vs";

		const away = document.createElement("div");
		away.className = "mmm-nextfixture-rot-team";
		if (this.config.showTeamBadges && event.strAwayTeamBadge) {
			const awayBadge = document.createElement("img");
			awayBadge.className = "mmm-nextfixture-badge";
			awayBadge.src = event.strAwayTeamBadge;
			awayBadge.alt = event.strAwayTeam || "";
			away.appendChild(awayBadge);
		}
		const awayName = document.createElement("div");
		awayName.className = "mmm-nextfixture-rot-teamname";
		awayName.textContent = event.strAwayTeam || "TBD";
		away.appendChild(awayName);

		match.appendChild(home);
		match.appendChild(vs);
		match.appendChild(away);
		pane.appendChild(match);

		if (this.config.showLeague && event.strLeague) {
			const league = document.createElement("div");
			league.className = "mmm-nextfixture-league";
			league.textContent = event.strLeague;
			pane.appendChild(league);
		}
		if (this.config.showVenue && event.strVenue) {
			const venue = document.createElement("div");
			venue.className = "mmm-nextfixture-venue";
			venue.textContent = event.strVenue;
			pane.appendChild(venue);
		}

		// Slight hint for past matches (keeps existing FT styling consistent)
		if (isPast) pane.classList.add("mmm-nextfixture-rot-pane--past");

		return pane;
	},

	getDom () {
		const wrapper = document.createElement("div");
		const isRotate = this.config.displayFormat === "rotate";
		wrapper.className = "mmm-nextfixture" + (isRotate ? " mmm-nextfixture--rotation" : "");
		if (this.config.widgetWidth) wrapper.style.setProperty("--mmm-nextfixture-width", String(this.config.widgetWidth));
		if (this.config.widgetMaxWidth) wrapper.style.setProperty("--mmm-nextfixture-max-width", String(this.config.widgetMaxWidth));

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

		if (isRotate) {
			// Used by CSS animations
			wrapper.style.setProperty("--mmm-nextfixture-fade-duration", `${this.rotationFadeDuration}ms`);

			const rotWrap = document.createElement("div");
			rotWrap.className = "mmm-nextfixture-rot-wrap";

			const active = this.fixtures[this.activeFixtureIndex];
			const prev = this.rotationTransition && this.prevFixtureIndex != null ? this.fixtures[this.prevFixtureIndex] : null;

			if (prev) rotWrap.appendChild(this.renderRotationPane(prev, "out"));
			rotWrap.appendChild(this.renderRotationPane(active, this.rotationTransition ? "in" : "static"));
			wrapper.appendChild(rotWrap);
		} else {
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
		}
		return wrapper;
	}
});
