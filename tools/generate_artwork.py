from pathlib import Path
from PIL import Image, ImageDraw
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
CONCEPTS = ROOT.parent / 'save-the-date-concepts'
sys.path.insert(0, str(CONCEPTS))
sys.path.insert(0, str(CONCEPTS))

from generate_save_the_dates import W, H, canvas, paper, text, tracked, rule, heart, font
from generate_expressive_alternatives import (
    gradient, clouds, painterly_hills, painted_cypress, olive_spray,
    bougainvillea, villa, birds, stone_wall, GREEN, GOLD, INK, CREAM,
)

ASSETS = ROOT / 'public' / 'assets'
ASSETS.mkdir(parents=True, exist_ok=True)
config = (ROOT / 'public' / 'event-details.js').read_text()
site_url = os.environ.get('SITE_URL') or re.search(r'siteUrl:\s*"([^"]+)"', config).group(1)
site_url = site_url.rstrip('/')
display_url = re.sub(r'^https?://', '', site_url)


def make_hero():
    width, height = 1800, 1400
    image = Image.new('RGB', (width, height), '#F5EBD7')
    gradient(image, (0, 0, width, height), '#D5DED0', '#F4DBB2')
    clouds(image, 28, (0, 20, width, 550), '#FFF5E1', 25)
    d = ImageDraw.Draw(image)
    d.ellipse((1370, 180, 1530, 340), fill='#D9AE63')
    painterly_hills(d, 670, height, 71, ['#D1CBA1', '#AFB581', '#859A6B', '#527354'])
    villa(d, 1120, 1250, .9, 42)
    for i, (x, h) in enumerate([(1050, 470), (1570, 570), (1670, 390), (160, 510), (270, 350)]):
        painted_cypress(d, x, 1370, h, 110+i)
    birds(d, 62, (300, 400, 1180, 600), 9)
    stone_wall(d, 1350, 22)
    image = paper(image, .035)
    image.save(ASSETS / 'tuscan-garden.webp', quality=92, method=6)


def make_branch():
    image = Image.new('RGBA', (600, 1000), (0, 0, 0, 0))
    d = ImageDraw.Draw(image)
    olive_spray(d, 70, 940, 900, -1.07, 121, 1.8)
    olive_spray(d, 155, 780, 460, -.48, 122, 1.15)
    image.save(ASSETS / 'olive-branch.png', optimize=True)


def make_qr():
    output = ASSETS / 'site-qr.png'
    subprocess.run(['swift', str(ROOT / 'tools' / 'make_qr.swift'), site_url, str(output)], check=True)
    return Image.open(output).convert('RGBA')


def make_invitation(qr):
    image = canvas('#F8F2E7')
    d = ImageDraw.Draw(image)
    d.rectangle((46, 46, W-46, H-46), outline='#72784D', width=2)
    d.rectangle((62, 62, W-62, H-62), outline='#C8C4A4', width=1)
    olive_spray(d, 50, 365, 480, -1.03, 131, 1.25)
    olive_spray(d, 1540, 350, 470, -2.10, 132, 1.25)
    bougainvillea(d, 65, 2360, 480, 133, 1)
    bougainvillea(d, 1535, 2360, 480, 134, -1)
    tracked(d, 125, 'A WEDDING VOW RENEWAL', 'bask', 27, '#81834B', 8)
    text(d, 225, 'Gem & Tom', 'didot', 154, '#33452F')
    heart(d, 800, 415, 48, '#81834B', 2)
    text(d, 465, '20 years of us, a lifetime to go…', 'bask_i', 48, '#33452F')
    tracked(d, 585, 'TOGETHER WITH OUR FAVOURITE PEOPLE,', 'bask', 29, INK, 2)
    tracked(d, 635, 'WE INVITE YOU TO CELEBRATE OUR VOW RENEWAL', 'bask', 29, INK, 2)
    tracked(d, 685, 'IN THE BEAUTIFUL TUSCAN COUNTRYSIDE.', 'bask', 29, INK, 2)
    text(d, 770, 'Twenty years of love, laughter, adventures and memories.\nWe want to celebrate surrounded by the friends and family\nwho mean the most to us.', 'bask_i', 33, INK)
    rule(d, 945, 300, 1300, '#81834B', 2)
    tracked(d, 995, 'SATURDAY 28TH AUGUST 2027', 'bask', 48, '#33452F', 4)
    text(d, 1070, '10:30am – 10pm', 'bask_i', 36, INK)
    tracked(d, 1130, 'AGRITURISMO VALLEVERDE', 'bask', 39, INK, 4)
    text(d, 1190, 'Via Montecarlo, 15/A', 'bask', 31, INK)
    text(d, 1235, '52027 San Giovanni Valdarno AR, Italy', 'bask', 31, INK)
    text(d, 1280, 'Full weekend itinerary for all guests, whether staying on site or joining for the day.', 'bask_i', 26, INK)
    text(d, 1340, 'Join us for a day filled with love, sunshine, delicious food,\nflowing drinks, music, dancing and unforgettable memories.', 'bask_i', 32, INK)
    text(d, 1460, 'La Dolce Vita — The Sweet Life', 'snell', 68, '#81834B')
    text(d, 1565, 'Here’s to the last 20 years, the next 20 years\nand everything in between.', 'bask_i', 30, INK)
    image = paper(image, .025)
    qr_size = 330
    qr = qr.resize((qr_size, qr_size), Image.Resampling.NEAREST)
    qr_x, qr_y = (W-qr_size)//2, 1680
    d = ImageDraw.Draw(image)
    d.rectangle((qr_x-22, qr_y-22, qr_x+qr_size+22, qr_y+qr_size+22), fill='#FFFDF7', outline='#C7BD9E', width=2)
    image.paste(qr, (qr_x, qr_y), qr)
    d = ImageDraw.Draw(image)
    tracked(d, 2040, 'SCAN TO VIEW THE INVITATION & RSVP', 'avenir_m', 25, '#33452F', 4)
    text(d, 2100, display_url, 'avenir_m', 28, '#33452F')
    tracked(d, 2200, 'PLEASE RESPOND BY 30TH JANUARY 2027', 'bask', 26, INK, 3)
    tracked(d, 2280, 'WITH ALL OUR LOVE, GEM & TOM', 'bask_i', 27, '#33452F', 2)
    output = ROOT / 'whatsapp-invitation.png'
    image.save(output, optimize=True)
    image.convert('RGB').save(ASSETS / 'whatsapp-invitation.jpg', quality=94, subsampling=0)


def make_message():
    message = f"""Gem & Tom — 20 years of us, a lifetime to go…

Together with our favourite people, we invite you to celebrate our wedding vow renewal in the beautiful Tuscan countryside.

Saturday 28th August 2027
10:30am – 10pm
Agriturismo Valleverde
Via Montecarlo, 15/A
52027 San Giovanni Valdarno AR, Italy

The celebrations begin on Friday 27th August with a welcome BBQ and drinks at 6:30pm, a pub quiz at 8pm, and music afterwards.

The full weekend itinerary is for everyone, including guests not staying on site. Saturday finishes with farewells to day guests at 10pm and bedtime for those staying over.

View the full invitation, travel guidance, itinerary and RSVP here:
{site_url}

Please respond by 30th January 2027. We hope you can join us!

With all our love,
Gem & Tom
"""
    (ROOT / 'whatsapp-message.txt').write_text(message)


if __name__ == '__main__':
    print('Creating website artwork…', flush=True)
    make_hero()
    make_branch()
    print(f'Creating QR code for {site_url}…', flush=True)
    qr = make_qr()
    make_invitation(qr)
    make_message()
    print('Done.')
