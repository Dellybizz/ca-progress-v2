import {brandSvg} from "./brand-geometry.mjs";

// A4 artwork. Add the subject and attempt to the open area between the badge
// and the waves when composing an individual question-paper cover.
export function pyqCoverSvg() {
  const logo = brandSvg("horizontal").replace("<svg ", '<svg x="357" y="90" width="286" height="48.24" ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1414" viewBox="0 0 1000 1414" role="img" aria-labelledby="title">
  <title id="title">CA Progress CA Intermediate PYQ cover</title>
  <defs>
    <linearGradient id="light-wave" x2="1" y2="1">
      <stop stop-color="#f8fbff"/>
      <stop offset="1" stop-color="#dceafa"/>
    </linearGradient>
    <linearGradient id="blue-wave" x2="1" y2="0">
      <stop stop-color="#eef5fc"/>
      <stop offset="1" stop-color="#b9d8f7"/>
    </linearGradient>
  </defs>
  <path fill="#fff" d="M0 0h1000v1414H0z"/>
  ${logo.trim()}
  <g text-anchor="middle" font-family="Arial, Liberation Sans, sans-serif" font-weight="700" fill="#101418">
    <text x="500" y="457" font-size="68">CA Intermediate</text>
    <path stroke="#535e69" stroke-width="2" d="M131 592h200m338 0h200"/>
    <rect x="356" y="535" width="288" height="112" rx="24" fill="#e0efff" stroke="#248bf3" stroke-width="4"/>
    <text x="500" y="624" font-size="89">PYQ</text>
  </g>
  <path fill="url(#light-wave)" d="M0 1310C189 1238 355 1263 514 1258S848 1058 1000 1088V1414H0Z"/>
  <path fill="url(#blue-wave)" d="M0 1414C227 1410 442 1363 616 1306S859 1135 1000 1158V1414Z"/>
</svg>
`;
}
