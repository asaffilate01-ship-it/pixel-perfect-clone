import { beds, label } from "./circuit-engine.js";
function point(i, r) {
  const angle = (i * Math.PI) / 10;
  return [200 + Math.sin(angle) * r, 200 - Math.cos(angle) * r];
}
function wedge(i, r, R) {
  return (
    "M" +
    point(i - 0.5, r) +
    " L" +
    point(i - 0.5, R) +
    " A" +
    R +
    " " +
    R +
    " 0 0 1 " +
    point(i + 0.5, R) +
    " L" +
    point(i + 0.5, r) +
    " A" +
    r +
    " " +
    r +
    " 0 0 0 " +
    point(i - 0.5, r) +
    " Z"
  );
}
export function board(marks = []) {
  let s =
    '<svg class="board" viewBox="0 0 400 400" role="img" aria-label="Dartboard. Tap a bed or use the controls below."><circle cx="200" cy="200" r="198" fill="#0b1217" stroke="#677d79" stroke-width="3"/>';
  for (const [i, n] of beds.entries()) {
    for (const [r, R, m] of [
      [16, 93, 1],
      [93, 103, 3],
      [103, 151, 1],
      [151, 161, 2],
    ]) {
      const color =
        m === 1
          ? i % 2
            ? "#f8e6c4"
            : "#19222a"
          : i % 2
            ? "#1cb881"
            : "#e34250";
      s +=
        '<path data-hit="' +
        (m * 100 + n) +
        '" d="' +
        wedge(i, r, R) +
        '" fill="' +
        color +
        '" stroke="#899793" stroke-width=".9"/>';
    }
    const [x, y] = point(i, 178);
    s +=
      '<text x="' +
      x +
      '" y="' +
      (y + 7) +
      '" fill="white" font-size="19" text-anchor="middle">' +
      n +
      "</text>";
  }
  s +=
    '<circle data-hit="25" cx="200" cy="200" r="16" fill="#139866"/><circle data-hit="50" cx="200" cy="200" r="7" fill="#ea344a"/>';
  for (const h of marks) {
    const [x, y] = point(
      beds.indexOf(h % 100),
      h === 50 ? 0 : h === 25 ? 12 : [0, 125, 156, 98][Math.floor(h / 100)],
    );
    s +=
      '<g pointer-events="none" transform="translate(' +
      x +
      " " +
      y +
      ') rotate(-35)"><title>' +
      label(h) +
      '</title><circle r="6" fill="none" stroke="#ffdd63" stroke-width="3"/><path d="M0 0V-42" stroke="#111" stroke-width="5"/><path d="M0 0V-42" stroke="white" stroke-width="2"/><path d="M0-31L-8-40V-53L0-48L8-53V-40Z" fill="#ffdb70" stroke="#482d14"/></g>';
  }
  return s + "</svg>";
}
