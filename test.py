import geopandas as gpd
import pandas as pd
from pathlib import Path
from shapely.geometry import MultiPolygon, box

# ============================================
# 0. Paths / input
# ============================================
base = Path("gadm")  # folder where your GADM shapefiles live

esp_path = base / "gadm41_ESP_2.shp"   # Spain, level 2 (provinces)
prt_path = base / "gadm41_PRT_0.shp"   # Portugal, level 0 (country)
fra_path = base / "gadm41_FRA_0.shp"   # France, level 0
mar_path = base / "gadm41_MAR_0.shp"   # Morocco, level 0

# ============================================
# 1. Load & normalize CRS
# ============================================
esp = gpd.read_file(esp_path).to_crs(epsg=4326)
prt = gpd.read_file(prt_path).to_crs(epsg=4326)
fra = gpd.read_file(fra_path).to_crs(epsg=4326)
mar = gpd.read_file(mar_path).to_crs(epsg=4326)

print("ESP columns:", esp.columns)
print("PRT columns:", prt.columns)
print("FRA columns:", fra.columns)
print("MAR columns:", mar.columns)

# --- REMOVE CANARY ISLANDS COMPLETELY -------------------------
esp = esp[~esp["NAME_2"].isin(["Las Palmas", "Santa Cruz de Tenerife"])]
# ---------------------------------------------------------------

# ============================================
# 2. Map Spanish provinces to board regions
# ============================================
board_region_by_province = {
    # --- Galicia & León (western block) ---
    "A Coruña": "Galicia_Leon",
    "La Coruña": "Galicia_Leon",
    "A Coruna": "Galicia_Leon",
    "La Coruna": "Galicia_Leon",
    "Lugo": "Galicia_Leon",
    "Ourense": "Galicia_Leon",
    "Orense": "Galicia_Leon",
    "Pontevedra": "Galicia_Leon",
    "León": "Galicia_Leon",
    "Leon": "Galicia_Leon",
    "Zamora": "Galicia_Leon",
    "Salamanca": "Galicia_Leon",
    "Valladolid": "Galicia_Leon",
    "Ávila": "Galicia_Leon",
    "Avila": "Galicia_Leon",
    "Segovia": "Galicia_Leon",
    "Palencia": "Galicia_Leon",

    # --- Basque County (thin coastal strip) ---
    "Asturias": "Basque",
    "Cantabria": "Basque",
    "Vizcaya": "Basque",
    "Biscay": "Basque",
    "Gipuzkoa": "Basque",
    "Guipúzcoa": "Basque",
    "Álava": "Basque",
    "Alava": "Basque",

    # --- Upper Ebro (central-northeast buffer blob) ---
    "Burgos": "Upper_Ebro",
    "Soria": "Upper_Ebro",
    "La Rioja": "Upper_Ebro",
    "Navarra": "Upper_Ebro",
    "Navarre": "Upper_Ebro",

    # --- Catalonia wedge (Aragón + Catalonia + Valencia) ---
    "Zaragoza": "Catalonia",
    "Huesca": "Catalonia",
    "Teruel": "Catalonia",
    "Barcelona": "Catalonia",
    "Girona": "Catalonia",
    "Gerona": "Catalonia",
    "Lleida": "Catalonia",
    "Lérida": "Catalonia",
    "Tarragona": "Catalonia",
    "Castellón": "Catalonia",
    "Castello": "Catalonia",
    "Castelló": "Catalonia",
    "Valencia": "Catalonia",
    "Alacant": "Catalonia",

    # --- Western Andalucía (plus Extremadura) ---
    "Huelva": "West_Andalucia",
    "Sevilla": "West_Andalucia",
    "Seville": "West_Andalucia",
    "Cádiz": "West_Andalucia",
    "Cadiz": "West_Andalucia",
    "Córdoba": "West_Andalucia",
    "Cordoba": "West_Andalucia",
    "Badajoz": "West_Andalucia",
    "Cáceres": "West_Andalucia",
    "Caceres": "West_Andalucia",

    # --- Eastern Andalucía (SE corner) ---
    "Alicante": "East_Andalucia",
    "Murcia": "East_Andalucia",
    "Jaén": "East_Andalucia",
    "Jaen": "East_Andalucia",
    "Granada": "East_Andalucia",
    "Málaga": "East_Andalucia",
    "Malaga": "East_Andalucia",
    "Almería": "East_Andalucia",
    "Almeria": "East_Andalucia",

    # --- Balearic Islands (separate blob on the right) ---
    "Islas Baleares": "Balearic_Islands",
    "Illes Balears": "Balearic_Islands",
    "Baleares": "Balearic_Islands",
}

esp["board_state"] = esp["NAME_2"].map(board_region_by_province)
esp["board_state"] = esp["board_state"].fillna("Madrid")

# ============================================
# 3. Dissolve Spanish provinces into board regions
# ============================================
board_regions_es = esp.dissolve(by="board_state", as_index=False)

# ============================================
# 4. Helper: main polygon from MultiPolygon
# ============================================
def largest_polygon(geom):
    """Return largest polygon (mainland) from MultiPolygon, or geom itself."""
    if isinstance(geom, MultiPolygon):
        return max(geom.geoms, key=lambda g: g.area)
    return geom

# ============================================
# 5. Portugal = single mainland blob
# ============================================
if "COUNTRY" in prt.columns:
    prt = prt[prt["COUNTRY"].str.contains("Portugal", case=False, na=False)]

prt_union = prt.unary_union
prt_mainland = largest_polygon(prt_union)

portugal = gpd.GeoDataFrame(
    {"board_state": ["Portugal"], "geometry": [prt_mainland]},
    crs="EPSG:4326",
)

# ============================================
# 6. Base Iberia land (Spain board regions + Portugal)
# ============================================
iberia = pd.concat(
    [board_regions_es[["board_state", "geometry"]], portugal],
    ignore_index=True,
)
iberia = iberia.set_crs(epsg=4326)

print("Iberia board regions:", iberia["board_state"].tolist())

# ============================================
# 7. Frame bounding box (based on Iberia only)
# ============================================
minx, miny, maxx, maxy = iberia.unary_union.bounds

# You were using something like: padding=2, then manual tweaks
outer_bbox = box(
    minx - 2.0,        # left
    miny - 0.5,        # bottom
    maxx + 1.0,        # right
    maxy + 1.0,        # top
)
frame_minx, frame_miny, frame_maxx, frame_maxy = outer_bbox.bounds
print("Frame bounds:", frame_minx, frame_miny, frame_maxx, frame_maxy)

# ============================================
# 8. Clip France & Morocco to the frame (same behaviour)
# ============================================
fra_union = fra.unary_union
fra_clipped = fra_union.intersection(outer_bbox)

france = gpd.GeoDataFrame(
    {"board_state": ["France"], "geometry": [fra_clipped]},
    crs="EPSG:4326",
)

mar_union = mar.unary_union
mar_clipped = mar_union.intersection(outer_bbox)

morocco = gpd.GeoDataFrame(
    {"board_state": ["Morocco"], "geometry": [mar_clipped]},
    crs="EPSG:4326",
)

# ============================================
# 9. Land = Iberia + France + Morocco
# ============================================
land = pd.concat(
    [iberia, france, morocco],
    ignore_index=True,
)
land = land.set_crs(epsg=4326)

land_union = land.unary_union

# ============================================
# 10. Sea area = frame minus land
# ============================================
sea_geom = outer_bbox.difference(land_union)

# ============================================
# 11. Custom sea tiles (piecewise bands)
# ============================================

# 1) Gibraltar-ish vertical line (≈ lon of Gibraltar, clipped to frame)
x_gib = max(frame_minx, min(frame_maxx, -5.35))  # Gibraltar ≈ -5.35° lon

# 2) Portugal east border (top-left of Iberia)
port_minx, port_miny, port_maxx, port_maxy = portugal.unary_union.bounds
x_portugal_east = max(frame_minx, min(frame_maxx, port_maxx)) - 1.0

# 3) Iberia middle in X
iberia_minx, _, iberia_maxx, _ = iberia.unary_union.bounds
x_iberia_mid = 0.5 * (iberia_minx + iberia_maxx) - 1.0

# 4) France west border inside the frame
fra_minx, _, fra_maxx, _ = fra_clipped.bounds
x_france_west = max(frame_minx, min(frame_maxx, fra_minx)) + 1.0

# --------------------------------------------
# Horizontal split at Gibraltar band
# --------------------------------------------
# You can tweak the "+ 6.0" to slide the band up/down
y_gib = frame_miny + 4.0

# Make sure it doesn't go outside the frame
y_gib = max(frame_miny, min(frame_maxy, y_gib))

# --------------------------------------------
# Tile specs exactly as you requested
# --------------------------------------------

tile_specs = [
    # ========= BOTTOM OF IBERIA =========
    # Sea_0: kept as is (left strip under Portugal/Spain)
    ("Sea_0",
        frame_minx, frame_miny,
        x_gib,      y_gib
    ),

    # Sea_1: from Gibraltar to frame right, up to around Balearic-ish band
    ("Sea_1",
        x_gib,      frame_miny,
        frame_maxx, y_gib
    ),

    # ========= TOP OF IBERIA =========
    # Sea_2: top-left – from frame left to approx Portugal east border
    ("Sea_2",
        frame_minx,      y_gib,     # bottom = Sea_0 upper bound
        x_portugal_east, frame_maxy
    ),

    # Sea_3: from Portugal east border to middle of Iberia
    ("Sea_3",
        x_portugal_east, y_gib,     # bottom ≈ "Iberia sea coast" band
        x_iberia_mid,    frame_maxy
    ),

    # Sea_4: from Iberia middle to France west border
    ("Sea_4",
        x_iberia_mid,  y_gib,
        x_france_west, frame_maxy
    ),

    # Sea_5: right side – from Iberia east coast to frame right,
    #        between France and the Gibraltar band
    ("Sea_5",
        iberia_maxx - 5.5, y_gib,     # left = Iberia east coast
        frame_maxx, frame_maxy  # right/top = frame edge, top = France side
    ),
]
sea_tiles = []
for tile_id, (name, x1, y1, x2, y2) in enumerate(tile_specs):
    cell = box(x1, y1, x2, y2)
    inter = cell.intersection(sea_geom)
    if not inter.is_empty:
        sea_tiles.append(
            {
                "board_state": name,
                "geometry": inter,
            }
        )

sea_gdf = gpd.GeoDataFrame(sea_tiles, crs="EPSG:4326")

# ============================================
# 12. Write outputs
# ============================================
# Land only (Spain blobs + Portugal + France + Morocco)
out_land = "iberia_land.geojson"
land.to_file(out_land, driver="GeoJSON")
print(f"Wrote {out_land}")

# Land + sea tiles
all_with_sea = pd.concat([land, sea_gdf], ignore_index=True)
out_land_sea = "iberia_land_sea.json"
all_with_sea.to_file(out_land_sea, driver="GeoJSON")
print(f"Wrote {out_land_sea}")
