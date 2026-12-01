// Boot logo: the backlight is wired straight to 3V3 and cannot dim, so the fade-in is done by
// redrawing the picture brighter each step.
#include "config.h"
#include "display.h"
#include "logo_jpg.h"

extern LGFX lcd;

void showBootLogo() {
  LGFX_Sprite pic;
  pic.setPsram(true);
  pic.setColorDepth(16);
  if (!pic.createSprite(lcd.width(), lcd.height())) return;
  pic.drawJpg(LOGO_JPG, sizeof LOGO_JPG, 0, 0);
  const uint16_t *src = (const uint16_t *)pic.getBuffer();   // stored byte-swapped
  static uint16_t line[480];
  int w = pic.width(), h = pic.height();
  for (int step = 1; step <= LOGO_FADE_STEPS; step++) {
    int a = step * 256 / LOGO_FADE_STEPS;
    lcd.startWrite();
    for (int y = 0; y < h; y++) {
      const uint16_t *row = src + y * w;
      for (int x = 0; x < w; x++) {
        uint16_t c = __builtin_bswap16(row[x]);
        int r = (c >> 11) * a >> 8, g = ((c >> 5) & 63) * a >> 8, b = (c & 31) * a >> 8;
        line[x] = r << 11 | g << 5 | b;
      }
      lcd.pushImage(0, y, w, 1, (lgfx::rgb565_t *)line);
    }
    lcd.endWrite();
  }
  delay(LOGO_HOLD_MS);
}
