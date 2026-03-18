# MMM-NextFixture

A [Magic Mirror²](https://magicmirror.builders/) module that shows **next fixtures** for your favourite teams using data from [TheSportsDB.com](https://www.thesportsdb.com/) free sports API.

## Features

- Next upcoming matches for a list of teams (any sport supported by TheSportsDB)
- Configurable refresh interval and number of fixtures
- Optional client-side rotation mode with fade transitions (no per-rotation API polling)
- Optional team badges, league name, and venue
- Works with the free API key; optional premium key for more teams/limits

## Installation

1. Clone into your Magic Mirror `modules` folder:
   ```bash
   cd modules
   git clone https://github.com/yourusername/MMM-NextFixture.git
   ```
2. No `npm install` required (uses Node built-ins and Magic Mirror’s moment.js).

## Configuration

Add the module to `config/config.js` in the `modules` array:

```javascript
{
  module: "MMM-NextFixture",
  position: "bottom_right",
  config: {
    teams: [133602, 133604, 134193],  // TheSportsDB team IDs
    updateInterval: 10 * 60 * 1000,   // 10 minutes
    apiKey: "",                        // Empty = free key "123". Set for premium.
    maxFixtures: 15,
    showLeague: true,
    showVenue: false,
    showTeamBadges: true,
    dateFormat: "ddd D MMM",
    timeFormat: "HH:mm",
    displayFormat: "rotate",  // "rotate" or "list"
    rotationTime: 5000,       // ms between fixture transitions
    rotationFadeDuration: 0  // 0 = auto (based on rotationTime)
  }
}
```

### Finding team IDs

- Browse [TheSportsDB.com](https://www.thesportsdb.com/) and open a team page; the ID is in the URL (e.g. `.../team/133602-liverpool` → team ID `133602`).
- Or use their [search](https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=Arsenal) and read `idTeam` from the JSON.

### Options

| Option           | Default              | Description                                      |
|------------------|----------------------|--------------------------------------------------|
| `teams`          | `[134193, 133604]`   | Array of TheSportsDB team IDs                    |
| `updateInterval` | `600000` (10 min)    | How often to refetch fixtures (ms)               |
| `apiKey`         | `""` (uses 123)      | Premium API key; leave empty for free tier       |
| `maxFixtures`    | `15`                 | Max number of fixtures to show                   |
| `showLeague`     | `true`               | Show competition name                            |
| `showVenue`      | `false`              | Show venue name                                  |
| `showTeamBadges` | `true`               | Show team badge images                           |
| `dateFormat`     | `"ddd D MMM"`        | Moment.js date format                            |
| `timeFormat`     | `"HH:mm"`            | Moment.js time format                            |
| `displayFormat`  | `"rotate"`          | `"rotate"` fades between fixtures, `"list"` shows all |
| `rotationTime`   | `5000`               | ms between fixture transitions (rotation mode) |
| `rotationFadeDuration` | `0`           | Fade duration in ms (0 = auto)                 |

## API limits (TheSportsDB)

- **Free:** 30 requests per minute; “next events” returns only **home** events per team.
- **Premium ($9/mo):** Higher limits and more events per team. Set your key in `apiKey`.

## License

MIT
