"""Draws every size of the Choomi icon: two circles sharing one smile. Run from the project folder: python3 scripts/make-icons.py"""
import io
import cairosvg
from PIL import Image, ImageChops
CORAL, WHITE, PINK, GOLD, INK = '#FF5A3C', '#FFFFFF', '#FF86B0', '#FFC24B', '#15131A'

def pair(left, right, face):
    return (f'<circle cx="52" cy="52" r="50" fill="{left}"/><circle cx="120" cy="52" r="50" fill="{right}"/>'
            f'<g fill="{face}"><ellipse cx="58" cy="42" rx="7" ry="9.5"/><ellipse cx="114" cy="42" rx="7" ry="9.5"/></g>'
            f'<path d="M60 64q26 24 52 0" fill="none" stroke="{face}" stroke-width="8" stroke-linecap="round"/>')

def draw(path, size, share, art, back=None, holes=False):
    k = size * share / 170; x, y = size / 2 - 86 * k, size / 2 - 52 * k
    if holes: art = pair('#fff', '#fff', '#000')  # one colour, with the face cut out
    fill = f'<rect width="{size}" height="{size}" fill="{back}"/>' if back else ''
    png = cairosvg.svg2png(f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}">{fill}<g transform="translate({x} {y}) scale({k})">{art}</g></svg>'.encode())
    image = Image.open(io.BytesIO(png)).convert('RGBA')
    if holes:
        shape = ImageChops.multiply(image.convert('L'), image.getchannel('A')); image = Image.new('RGBA', image.size, '#fff'); image.putalpha(shape)
    (image.convert('RGB') if back else image).save(path)

color = pair(WHITE, GOLD, INK)
draw('assets/icon.png', 1024, .76, color, CORAL)
draw('assets/android-icon-foreground.png', 1024, .54, color)
draw('assets/android-icon-monochrome.png', 1024, .54, '', holes=True)
draw('assets/notification-icon.png', 96, .96, '', holes=True)
draw('assets/splash-icon.png', 1024, .9, pair(PINK, GOLD, INK))
draw('assets/favicon.png', 96, .84, color, CORAL)
draw('public/welcome/img/icon.png', 96, .84, color, CORAL)
