# places.py out.tsv a.zip b.zip ...: name, other names, kind, street, town, points ("lat,lon lat,lon ..." for a street, one point for the rest)
import json, sys, zipfile
from concurrent.futures import ProcessPoolExecutor
KINDS = ('amenity', 'shop', 'tourism', 'healthcare', 'railway', 'public_transport', 'aeroway', 'place', 'highway', 'historic', 'leisure', 'religion', 'building', 'man_made', 'landuse')
clean = lambda s: ' '.join(str(s or '').split())

def rows(z):
    out = []; z = zipfile.ZipFile(z)
    for line in z.open(next(n for n in z.namelist() if n.endswith('.geojson'))):
        if b'"name": null' in line or b'"Feature"' not in line: continue
        try: f = json.loads(line.strip().rstrip(b','))
        except ValueError: continue
        t, g = f['properties'], f['geometry']; name = clean(t.get('name'))
        if not name or not g: continue
        if g['type'] == 'GeometryCollection':
            if not g['geometries']: continue
            g = g['geometries'][0]
        kind = next((k if t[k] == 'yes' else f'{k}:{t[k]}' for k in KINDS if t.get(k)), '')
        c = g['coordinates']
        if g['type'] == 'LineString':
            step = max(1, len(c) // 12); pts = c[::step] + ([c[-1]] if (len(c) - 1) % step else [])
        elif g['type'] == 'Point': pts = [c]
        else:
            while isinstance(c[0][0], list): c = c[0]
            pts = [[sum(p[0] for p in c) / len(c), sum(p[1] for p in c) / len(c)]]
        alt = '; '.join(dict.fromkeys(clean(t[k]) for k in ('name_en', 'name_fil', 'name_latin') if t.get(k) and clean(t[k]) != name))
        town = ', '.join(dict.fromkeys(clean(t[k]) for k in ('adm4_name', 'adm3_name') if t.get(k)))
        out.append((name, alt, kind, clean(t.get('addr_street')), town, ' '.join(f'{p[1]:.5f},{p[0]:.5f}' for p in pts)))
    return out

if __name__ == '__main__':
    seen = set()
    with ProcessPoolExecutor(4) as pool, open(sys.argv[1], 'w') as out:
        for part in pool.map(rows, sys.argv[2:]):
            for r in part:
                if (r[0], r[5]) not in seen: seen.add((r[0], r[5])); out.write('\t'.join(r) + '\n')
    print(len(seen), 'places')
