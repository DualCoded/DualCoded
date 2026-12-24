"""Cuts the background out of the main photo of every piece for sale that has no cutout yet, and of its other side
(the photo whose outline matches the main one), which the site shows on hover.

Run by .github/workflows/cutouts.yml. Reads the public inventory, writes cutouts/<id>.webp, cutouts/<id>-b.webp and cutouts.js.
  python .github/cutouts.py --check   only says whether there is anything to do (no extra packages needed)
  python .github/cutouts.py           makes the missing cutouts
A result that looks torn is not used: the site keeps the normal photo, and that photo isn't tried again.
"""
import io, json, os, re, sys, urllib.request, zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = os.path.join(ROOT, "cutouts.js")
W, H = 800, 1000
MAX_PER_RUN = 15


def get(url, headers=None):
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers or {"User-Agent": "Mozilla/5.0"}), timeout=40) as r:
        return r.read(30_000_000)


def inventory():
    cfg = open(os.path.join(ROOT, "config.js"), encoding="utf-8").read()
    url = re.search(r'SUPABASE_URL: "([^"]+)"', cfg)[1]
    key = re.search(r'SUPABASE_ANON_KEY: "([^"]+)"', cfg)[1]   # the public, read-only key the site itself uses
    return json.loads(get(url + "/rest/v1/items?select=id,title,photos&status=in.(available,hold)&order=created_at.desc",
                          {"apikey": key, "Authorization": "Bearer " + key}))


def photo_key(url):
    """The part of a photo's address that changes when the photo changes, whatever size is asked for."""
    m = re.search(r"//media-photos\.depop\.com/.+/([^/]+)/P\d+\.jpg", url)
    return m[1] if m else url


def load():
    """cutouts.js in pieces: the text around its two lists, and the lists."""
    text = open(JS, encoding="utf-8").read()
    top, rest = text.split("window.DC_OTHER_SIDE = ")
    sides, rest = rest.split("};", 1)
    mid, cuts = rest.split("window.DC_CUTOUTS = ")
    return top, json.loads(sides + "}"), mid, json.loads(cuts.rstrip().rstrip(";"))


def save(top, sides, mid, cuts):
    rows = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in sides.items())
    with open(JS, "w", encoding="utf-8", newline="\n") as f:
        f.write(top + "window.DC_OTHER_SIDE = {\n" + rows + "\n};" + mid + "window.DC_CUTOUTS = " + json.dumps(cuts, indent=2) + ";\n")


def photo_set(i):
    """Changes when any photo is added, removed or swapped."""
    return "-%08x" % zlib.crc32(" ".join(photo_key(p) for p in i["photos"] if p).encode())


def missing(items, cuts, sides):
    """What to make: (short id, main photo, piece, main photo needed?, other side needed?)"""
    out = []
    for i in items:
        k = str(i["id"])[:8]
        if not re.fullmatch(r"[0-9a-f]{8}", k) or not i.get("photos") or not i["photos"][0]:
            continue
        key = photo_key(i["photos"][0])
        main = cuts.get(k) not in (key, "-" + key)   # "-": tried, the result wasn't good enough
        have = sides.get(k, [""])[0]
        other = have != photo_set(i) and have not in [photo_key(p) for p in i["photos"][1:] if p]
        if main or (other and cuts.get(k) == key):
            out.append((k, key, i, main, other))
    return out[:MAX_PER_RUN]


def problem(alpha):
    """Why a cutout can't be used, or an empty string if it looks right."""
    import numpy as np
    from scipy import ndimage as nd
    a = np.asarray(alpha.resize((320, 320)))
    m = a > 128
    cover = m.mean()
    if not .06 < cover < .9:
        return f"covers {cover:.0%} of the photo"
    solid = nd.binary_fill_holes(nd.binary_closing(np.pad(m, 20), iterations=12))
    if m.sum() / solid.sum() < .88:
        return f"torn: only {m.sum() / solid.sum():.0%} solid"
    soft = ((a > 40) & (a < 215)).sum() / m.sum()
    if soft > .12:
        return f"{soft:.0%} see-through"
    ys, xs = np.where(m)
    if (ys.max() - ys.min()) < 90 or (xs.max() - xs.min()) < 90:
        return "too small: probably only part of the piece"
    return ""


def tidy(photo, cut):
    """Drops stray specks (a smudge on the floor, a drawer handle) and fills in a print that was cut out by mistake."""
    import numpy as np
    from PIL import Image
    from scipy import ndimage as nd
    a = np.asarray(cut.getchannel("A")).copy()
    lab, n = nd.label(a > 24)
    if n > 1:
        size = np.bincount(lab.ravel())
        size[0] = 0
        a[(size < size.max() * .06)[lab] & (lab > 0)] = 0
    if problem(Image.fromarray(a)).startswith("torn"):
        a[nd.binary_erosion(nd.binary_fill_holes(a > 128), iterations=2) & (a < 250)] = 255
    out = photo.convert("RGBA")
    solid = Image.fromarray(np.where(a > 250, 255, 0).astype("uint8"))
    out = Image.composite(out, cut, solid)   # filled-in parts come from the photo, soft edges from the cutout
    out.putalpha(Image.fromarray(a))
    return out


def frame(cut):
    """Centers the piece on the 4:5 canvas the shop's cards use."""
    from PIL import Image
    x0, y0, x1, y1 = cut.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    y0 += 4 * (y0 <= 3)
    y1 -= 12 * (y1 >= cut.height - 3)   # a hem cut off by the photo leaves a pale strip
    cut = cut.crop((x0, y0, x1, y1))
    s = min(W * .92 / cut.width, H * .86 / cut.height)
    cut = cut.resize((round(cut.width * s), round(cut.height * s)), Image.LANCZOS)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.paste(cut, ((W - cut.width) // 2, (H - cut.height) // 2))
    return out


def outline(alpha):
    """The piece's outline stretched to a square, how much of it runs off the photo, and its proportions."""
    import numpy as np
    from PIL import Image
    a = np.asarray(alpha.resize((320, 320))) > 128
    if a.mean() < .04:
        return None
    y, x = np.where(a)
    box = Image.fromarray(a[y.min():y.max() + 1, x.min():x.max() + 1]).resize((100, 100))
    edge = np.concatenate([a[:3].any(0), a[-3:].any(0), a[:, :3].any(1), a[:, -3:].any(1)]).mean()
    return np.asarray(box), edge, (x.max() - x.min()) / (y.max() - y.min())


def match(a, b):
    """0 to 1: how well photo b could be the other side of photo a. Close-ups, tape measures and mannequins score 0."""
    if not a or not b or b[1] > .165 or not .8 < b[2] / a[2] < 1.3:
        return 0
    return max((a[0] & m).sum() / (a[0] | m).sum() for m in (b[0], b[0][:, ::-1]))


def main():
    top, sides, mid, cuts = load()
    todo = missing(inventory(), cuts, sides)
    print(f"{len(todo)} to cut out:", ", ".join(ascii(i["title"]) for _, _, i, _, _ in todo) or "nothing new")
    if "--check" in sys.argv:
        if os.environ.get("GITHUB_OUTPUT"):
            open(os.environ["GITHUB_OUTPUT"], "a").write(f"todo={len(todo)}\n")
        return
    if not todo:
        return
    from PIL import Image, ImageOps
    from rembg import new_session, remove
    session = new_session("birefnet-general-lite", providers=["CPUExecutionProvider"])

    def cut_out(url):
        photo = ImageOps.exif_transpose(Image.open(io.BytesIO(get(url)))).convert("RGB")
        photo.thumbnail((1600, 1600))
        return tidy(photo, remove(photo, session=session))

    os.makedirs(os.path.join(ROOT, "cutouts"), exist_ok=True)
    for k, key, i, main_too, other_too in todo:
        try:
            front = cut_out(i["photos"][0])
            if main_too:
                bad = problem(front.getchannel("A"))
                if not bad:
                    frame(front).save(os.path.join(ROOT, "cutouts", k + ".webp"), quality=84, method=6)
                cuts[k] = ("-" if bad else "") + key
                print(k, f"front not used, {bad}" if bad else "front done")
            if not other_too or cuts[k] != key:
                continue
            shape, best = outline(front.getchannel("A")), (.75, None, None)
            for url in [p for p in i["photos"][1:6] if p]:
                c = cut_out(url)
                score = 0 if problem(c.getchannel("A")) else match(shape, outline(c.getchannel("A")))
                if score > best[0] + .02:   # a tie goes to the earlier photo: the measured ones come last
                    best = (score, url, c)
                if score > .9:
                    break
            if best[1]:
                frame(best[2]).save(os.path.join(ROOT, "cutouts", k + "-b.webp"), quality=84, method=6)
                sides[k] = [photo_key(best[1]), "Back", "Front"]
                print(k, f"other side done, photo {i['photos'].index(best[1]) + 1}, match {best[0]:.2f}")
            else:
                sides[k] = [photo_set(i)]
                print(k, "no photo of the other side found")
        except OSError as e:   # a photo couldn't be fetched: try again next time
            print(k, "skipped for now:", type(e).__name__)
    save(top, sides, mid, cuts)


if __name__ == "__main__":
    main()
