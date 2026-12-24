// ภาพทุ่งไถร่องกับแสงเช้า (D45) วาดด้วย SVG ใช้สีจาก tokens.css
// height = ความสูงภาพ (px) horizon = ระยะจากขอบบนถึงเส้นขอบฟ้า · ร่องไถวิ่งเข้าหาดวงอาทิตย์ ซึ่งอยู่ค่อนขวาของจอเสมอ
window.ASP_LAND = (function () {
  "use strict";
  var W = 1600, SUN = 875, ROWS = 88;
  function svg(height, horizon) {
    var depth = (height - horizon) / 220, furrows = "", hills = "M0 " + (horizon + 2) + "V" + (horizon - 20);
    for (var i = 0; i < ROWS; i++) {
      var a = i - ROWS / 2, b = a + 1;
      furrows += '<path fill="var(--field-' + (i % 2 ? 700 : 600) + ')" d="M' + (SUN + a * 5.45) + " " + horizon + "L" + (SUN + b * 5.45) + " " + horizon +
        "L" + (SUN + b * 68 * depth) + " " + height + "L" + (SUN + a * 68 * depth) + " " + height + 'z"/>';
    }
    for (var k = 0; k < 5; k++) hills += "q50-20 105-4t95 6q60-20 110-4t65 2";
    hills += "V" + (horizon + 2) + "z";
    return '<svg class="land" viewBox="0 0 ' + W + " " + height + '" height="' + height + '" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="land-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky-50)"/><stop offset="1" stop-color="var(--sky-100)"/></linearGradient></defs>' +
      '<rect width="' + W + '" height="' + (horizon + 2) + '" fill="url(#land-sky)"/><circle cx="' + SUN + '" cy="' + (horizon - 16) + '" r="34" fill="var(--gold-500)"/>' +
      '<path fill="var(--hill-300)" d="' + hills + '"/><rect y="' + horizon + '" width="' + W + '" height="' + (height - horizon) + '" fill="var(--field-700)"/>' + furrows + "</svg>";
  }
  return { svg: svg };
})();
