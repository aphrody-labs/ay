# bun v0.0.71 (2022-02-25)
https://github.com/oven-sh/bun/releases/tag/bun-v0.0.71

To upgrade:
```bash
bun upgrade

```
<details>
<summary>Having trouble?</summary>

```bash
# Try this
curl https://bun.sh/install | bash
```

Please let me know though if it doesn't work and you're on bun v0.0.69.  bun v0.0.61 - v0.0.68 had issues with the HTTP client
</details>

## Highlights:

- More reliable `bun install`: numerous bug fixes to linking, serialization, deserialization, extracting files. It probably works in many projects now. There are still a couple bugs that need to be fixed, no node-gyp yet, and `git`/`github` dependencies don't work yet
- "Copy as markdown" for error messages
- Macros can now be used like regular JavaScript, with automatic conversion of primitives & objects to Bun's AST
- `bun pm hash` returns a hash of the resolved all package@version in your lockfile
- `bun install --global` lets you globally install npm packages with bun!
- bug fixes to bun dev & bun run
- `TextEncoder`, `TextDecoder`, `process.exit`, `crypto.randomUUID`, `crypto.randomBytes` are now available in bun.js
- Better support for Next.js v12.1

```bash
# Install a package globally with bun install
> bun install -g typescript

# "bun i" is shorthand for bun install
> bun i -g typescript

# It symlinks into your $BUN_INSTALL/bin folder
> which tsc
/Users/jarred/.bun/bin/tsc

# print the path of the global bin
> bun pm -g bin 
/Users/jarred/.bun/bin
```

#### Lowlights:
- Breaking changes to `bun install` lockfile format change means your next `bun install` will invalidate existing ones. The changes improve the reliability of saving and loading the lockfile

### "Copy as markdown" button for error messages

Before this release, `bun dev` did not support displaying runtime errors. It only showed errors for build/ssr 🙈 

<img height=300 src=https://user-images.githubusercontent.com/709451/155702170-2a42660c-7e22-4055-8030-90485e830d61.gif />

### Use macros like regular JavaScript

Now you can move code from runtime to build-time by writing ordinary javascript.

Input:
```js
// This line is removed at build time
import {weatherIn} from 'macro:./weather'

// This function call is replaced with the value of `weatherIn(94609)` at build-time
const {current_condition: [{temp_F: degrees}]} = weatherIn(94609);

export default `It is ${degrees} in Oakland, California`
```

weather.js:
```js
export async function weatherIn(call) {
    const location = call.arguments[0];
    return fetch(`https://wttr.in/${location.toString()}?format=j1`)
} 
```

Output:
```js
const {
  current_condition: [{ temp_F: degrees }]
} = {
  current_condition: [
    {
      temp_F: "42"
    }
  ]
};
// once bun gets a minifier, this line would be all that remains
export default `It is ${degrees} in Oakland, California`;
```


<details>

<summary>Normally, this 48 KB of JSON would be fetched client-side</summary>

```json
{
    "current_condition": [
        {
            "FeelsLikeC": "4",
            "FeelsLikeF": "39",
            "cloudcover": "100",
            "humidity": "79",
            "localObsDateTime": "2022-02-25 03:18 AM",
            "observation_time": "11:18 AM",
            "precipInches": "0.0",
            "precipMM": "0.0",
            "pressure": "1026",
            "pressureInches": "30",
            "temp_C": "4",
            "temp_F": "40",
            "uvIndex": "1",
            "visibility": "16",
            "visibilityMiles": "9",
            "weatherCode": "122",
            "weatherDesc": [
                {
                    "value": "Overcast"
                }
            ],
            "weatherIconUrl": [
                {
                    "value": ""
                }
            ],
            "winddir16Point": "ENE",
            "winddirDegree": "70",
            "windspeedKmph": "7",
            "windspeedMiles": "4"
        }
    ],
    "nearest_area": [
        {
            "areaName": [
                {
                    "value": "Emeryville"
                }
            ],
            "country": [
                {
                    "value": "United States of America"
                }
            ],
            "latitude": "37.831",
            "longitude": "-122.284",
            "population": "0",
            "region": [
                {
                    "value": "California"
                }
            ],
            "weatherUrl": [
                {
                    "value": ""
                }
            ]
        }
    ],
    "request": [
        {
            "query": "Lat 37.83 and Lon -122.26",
            "type": "LatLon"
        }
    ],
    "weather": [
        {
            "astronomy": [
                {
                    "moon_illumination": "24",
                    "moon_phase": "Last Quarter",
                    "moonrise": "03:03 AM",
                    "moonset": "12:25 PM",
                    "sunrise": "06:46 AM",
                    "sunset": "05:59 PM"
                }
            ],
            "avgtempC": "10",
            "avgtempF": "49",
            "date": "2022-02-25",
            "hourly": [
                {
                    "DewPointC": "2",
                    "DewPointF": "36",
                    "FeelsLikeC": "5",
                    "FeelsLikeF": "42",
                    "HeatIndexC": "7",
                    "HeatIndexF": "44",
                    "WindChillC": "5",
                    "WindChillF": "42",
                    "WindGustKmph": "11",
                    "WindGustMiles": "7",
                    "chanceoffog": "0",
                    "chanceoffrost": "0",
                    "chanceofhightemp": "0",
                    "chanceofovercast": "0",
                    "chanceofrain": "0",
                    "chanceofremdry": "82",
                    "chanceofsnow": "0",
                    "chanceofsun
