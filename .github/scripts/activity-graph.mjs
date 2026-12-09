// Generate an SVG line chart of daily contributions (last 31 days)
// Usage: node activity-graph.mjs <username> <output.svg>   (env GITHUB_TOKEN)
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const [user, out] = process.argv.slice(2);
const token = process.env.GITHUB_TOKEN;
const DAYS = 31;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    Authorization: `bearer ${token}`,
    "Content-Type": "application/json",
    "User-Agent": "readme-activity-graph",
  },
  body: JSON.stringify({
    query: `query($login:String!){user(login:$login){name contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`,
    variables: { login: user },
  }),
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));

const days = json.data.user.contributionsCollection.contributionCalendar.weeks
  .flatMap((w) => w.contributionDays)
  .slice(-DAYS);

// Layout & Tokyo Night palette
const W = 1000, H = 320;
const pad = { l: 60, r: 30, t: 55, b: 50 };
const c = { bg: "#1a1b27", title: "#70a5fd", text: "#a9b1d6", grid: "#2a2e42", line: "#70a5fd", point: "#bf91f3" };
const max = Math.max(4, ...days.map((d) => d.contributionCount));
const step = Math.ceil(max / 4);
const yMax = step * 4;
const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
const x = (i) => pad.l + (i * pw) / (days.length - 1);
const y = (v) => pad.t + ph - (v * ph) / yMax;

const pts = days.map((d, i) => [x(i), y(d.contributionCount)]);
const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
const area = `${line} L${x(days.length - 1).toFixed(1)},${y(0)} L${x(0)},${y(0)} Z`;

const grid = [0, 1, 2, 3, 4].map((k) => {
  const v = k * step;
  return `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="${c.grid}" stroke-dasharray="4 4"/>
  <text x="${pad.l - 12}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
}).join("\n  ");

const xLabels = days.map((d, i) =>
  `<text x="${x(i)}" y="${H - pad.b + 20}" text-anchor="middle">${Number(d.date.slice(8))}</text>`
).join("");

const dots = pts.map(([px, py], i) =>
  `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.5" fill="${c.point}"><title>${days[i].date}: ${days[i].contributionCount}</title></circle>`
).join("");

const name = json.data.user.name || user;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Ubuntu, sans-serif">
  <defs>
    <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.line}" stop-opacity="0.45"/>
      <stop offset="1" stop-color="${c.line}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" rx="6" fill="${c.bg}"/>
  <text x="${W / 2}" y="32" text-anchor="middle" fill="${c.title}" font-size="20" font-weight="600">${name}'s Contribution Graph</text>
  <g fill="${c.text}" font-size="12">
  ${grid}
  ${xLabels}
  <text x="${W / 2}" y="${H - 8}" text-anchor="middle">Days (last ${DAYS})</text>
  <text transform="translate(18 ${pad.t + ph / 2}) rotate(-90)" text-anchor="middle">Contributions</text>
  </g>
  <path d="${area}" fill="url(#fill)"/>
  <path d="${line}" fill="none" stroke="${c.line}" stroke-width="2.5" stroke-linejoin="round"/>
  ${dots}
</svg>
`;

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, svg);
console.log(`wrote ${out} (${days.length} days, max ${max})`);
