# What Keeps Us Going

[Open the installation](https://olgaiv39.github.io/advent-of-slop-13-energy-sources/) · [Advent of AI Slop, Day 13](https://advent-of-slop.quesma.com/day/13/)

Adjust nineteen bipolar sliders or start from one of four preset portraits. Each value changes a distinct property of a shared generative sculpture. Pause or enlarge the piece, copy a configuration link, or export artwork and gallery posters as 2400 × 3000 PNGs.

Canvas draws the parametric ribbons, etched geometry, grain, and seeded highlights. Settings determine a reproducible composition, and the print always uses a fixed animation phase. The optional title stays in local browser storage and is omitted from the configuration hash. The art is a subjective visual interpretation.

## Development

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm build
```

## Sources and how it was made

- The [Advent starter](https://github.com/QuesmaOrg/advent-of-slop-template) supplies the badge and GitHub Pages workflow.
- All imagery is locally rendered from original TypeScript procedures. The interface and printed typography use system fonts.
- Built with OpenAI GPT-6 using Codex. Exact token usage was unavailable.

## Docker

Run `docker compose up --build` to serve the production build locally. See the [Docker guide](docs/docker.md) for the port, development and validation commands.

## Local portraits and links

Opening a configuration link shows an editable preview. Its settings and optional title stay in that tab until you choose **Save as my portrait** and review the current browser slot. **Return to my portrait** restores the local draft. Configuration links carry only the 19 settings. The Advent badge shares the page address without a configuration.

Storage failures leave changes open in the tab. Use **Retry saving** or **Review storage** to resume. The review checks the same saved bytes again before replacing them. Another tab can still write between a browser storage read and write, since localStorage has no transaction covering both operations.
