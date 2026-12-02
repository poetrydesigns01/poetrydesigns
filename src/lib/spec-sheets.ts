/*
 * Copyright 2026 AvlysAI Pvt. Ltd. All rights reserved.
 */
import type { CategoryId } from "./firm-data";
import { inr } from "./format";

// Poetry's specification sheets, one per spec the business team sells, transcribed row by
// row from the 2026 sheets: CB6H11_2026 (6-inch cement block), CB8H12_2026 (8-inch cement
// block) and EB6H11 Poetry Earth (6-inch earth block). The 8-inch earth block and the
// farmhouse sheets were not received: they are seeded from the nearest sheet (see `basis`)
// for the admin to correct in Setup. Every line keeps the sheet's own words and spelling.
// Nothing here reads a clock.

export type SpecId = "cb6" | "cb8" | "eb6" | "eb8" | "farmhouse";

export const SPEC_IDS: SpecId[] = ["cb6", "cb8", "eb6", "eb8", "farmhouse"];

/** Included in the rate, a chargeable extra, or non-tendered (NT: charged extra + installation + the NT margin). */
export type SpecLineStatus = "included" | "extra" | "nt";

export type SpecLine = {
  /** Stable within a sheet; the same item has the same id on every sheet ("b-fittings"). */
  id: string;
  /** The sheet's "Particulars" column. */
  particular: string;
  /** The sheet's "Specs" column; "" where the sheet leaves it blank. */
  spec: string;
  status: SpecLineStatus;
};

export type SpecSection = {
  /** Stable: "structure", "misc". */
  id: string;
  /** The sheet's "Sr. No.", as printed ("1", "6", "01"). */
  no: string;
  /** The sheet's "Category" column, as printed. */
  title: string;
  /** A note that spans the section's spec column (the design options paragraph). */
  note?: string;
  lines: SpecLine[];
};

export type SpecSheet = {
  id: SpecId;
  /** Poetry's code: "CB6H11_2026". */
  code: string;
  /** Short and plain: "6-inch cement block". */
  name: string;
  /** The sheet's heading row: "Poetry 2026 | Specs for Premium Poetry Villa". */
  title: string;
  /** Per sq ft of built-up area, before GST. */
  rate: number;
  /** The milestone template (and project category) a project on this spec follows. */
  category: CategoryId;
  /** Architectural planning and design: the fee per sq ft, whether it is on top of the rate, and the fee after three options. */
  designFee: { perSqFt: number; additional: boolean; afterThreeOptions: number };
  /** NT items: charged extra + installation + this margin, in %. */
  ntMargin: number;
  sections: SpecSection[];
  /** The notes under the table, in order. */
  notes: string[];
  /** The line at the foot of the sheet. */
  footer: string;
  /**
   * Set on a sheet not received from Poetry: what it was seeded from. For staff reports
   * only; never shown to clients.
   */
  basis?: string;
};

/** "₹2,300 spec": how a spec is named by its tier. */
export function tierLabel(rate: number): string {
  return `${inr(rate)} spec`;
}

/** The spec a category's projects were sold on before specs were chosen one by one. */
export const SPEC_FOR_CATEGORY: Record<CategoryId, SpecId> = {
  "cement-blocks": "cb6",
  "city-villa": "cb8",
  eco: "eb6",
  farmhouse: "farmhouse",
};

// ---- Line helpers ----

const inc = (id: string, particular: string, spec = ""): SpecLine => ({ id, particular, spec, status: "included" });
const extra = (id: string, particular: string, spec: string): SpecLine => ({ id, particular, spec, status: "extra" });
const nt = (id: string, particular: string, spec: string): SpecLine => ({ id, particular, spec, status: "nt" });

// ---- Shared words ----

const OPTIONS_TAIL =
  "An Option is considered changed when the design brief is changed by the client or if there is a major deviation from the previous design requirement with respect to number of bedrooms, position of the staircase, position of main door, change in garden spaces, style/theme of elevation etc. Minor changes like change in dimensions or slight modification of the spaces, increase/decrease of opening, etc. shall be considered as an iteration within an option and there is no limit to such changes. And other changes may be discussed and decided mutually at the time of planning.";

const CB6_OPTIONS = `For turn-key projects upto 3 Options are complimentary in 2D as well as 3D planning. Post 3 options the designing fee of Rs. 200.00/- per sq. ft. of the built-up area shall kick-in. An Option is defined as a design formulated based on the design brief given by the client with minor modifications. ${OPTIONS_TAIL}`;

const CB8_OPTIONS = `For turn-key projects upto 3 Options are complimentary in 2D as well as 3D planning. Post 3 options or any subsequent aleration to the design shall attract the designing fee of Rs. 200.00/- per sq. ft. of the built-up are. An Option is defined as a design formulated based on the design brief given by the client. ${OPTIONS_TAIL}`;

const EB_OPTIONS = `For turn-key projects upto 3 Options are complimentary in 2D as well as 3D planning. Post 3 options the designing fee of Rs. 300.00/- per sq. ft. of the built-up area shall kick-in. An Option is defined as a design formulated based on the design brief given by the client with minor modifications. ${OPTIONS_TAIL}`;

const GENERIC_NOTE =
  "Note: - This is a Generic Specification for 2026 and not a Contract. This is subject to change post design finalization. GST & applicable taxes extra.";

const FOOTER = "Private and confidential, not be shared without prior written consent from Poetry Constructions.";

function ntNote(margin: number, catalog: boolean): string {
  const tail = catalog ? " Any design/item not part of POETRY’s proposed catalog shall also be non-tendered." : "";
  return `*NT stands for non-tendered items which shall be charged extra + installation + ${margin}% margins.${tail}`;
}

// ---- CB6H11_2026: 6-inch cement block, Rs. 2300 + applicable taxes ----

const cb6: SpecSheet = {
  id: "cb6",
  code: "CB6H11_2026",
  name: "6-inch cement block",
  title: "Poetry 2026 | Specs for Premium Poetry Villa",
  rate: 2300,
  category: "cement-blocks",
  designFee: { perSqFt: 300, additional: false, afterThreeOptions: 200 },
  ntMargin: 25,
  sections: [
    {
      id: "design",
      no: "1",
      title: "Professional Architectural Planning & Design: Rs. 300/sq. ft.",
      note: CB6_OPTIONS,
      lines: [
        inc("d-3d", "3D Modeling & designing on Google Sketch Up"),
        inc("d-2d", "2D Floor Plan on Auto CAD"),
        inc("d-drawings", "Structural Design, Plumbing Drawing & Electrical Drawing"),
        inc("d-elevation", "Front Elevation"),
        inc("d-railing", "Staircase railing detailing"),
        inc("d-pdf", "All the designs will be provided in non-editable PDF format"),
      ],
    },
    {
      id: "structure",
      no: "2",
      title: "Structure",
      lines: [
        inc("s-aggregates", "Aggregates", "20mm & 40 mm"),
        inc("s-steel", "Steel", "Premium Primary Steel Fe-550D/Fe-500D"),
        inc("s-rcc", "RCC Design Mix", "M25 - 25 Mpa 3625 psi"),
        inc("s-cement-structure", "Cement - Structural Works", "53 Grade OPC"),
        inc("s-cement-plaster", "Cement - Plastering Works", "43 Grade OPC"),
        inc("s-outer-blocks", "Blocks - Outer Walls (High-pressure Compressed)", "6 inches Hydraulic High Compression Concrete Blocks"),
        inc("s-inner-blocks", "Blocks - Inner Walls (High-pressure Compressed)", "4 inches Concrete Blocks"),
        inc("s-footing-depth", "Footing Depth", "6 feet"),
        inc("s-footing-pit", "Footing Pit Size", "5 x 5 Feet"),
        inc("s-plinth", "Plinth Height", "2.5 feet/Architect's Advise"),
        inc("s-lintel", "Lintel Height", "8 feet"),
        inc("s-floor-height", "Floor to Floor height", "11 feet/Architect's Advise"),
      ],
    },
    {
      id: "flooring",
      no: "3",
      title: "Flooring",
      lines: [
        inc("f-living", "Living & Family Area", "Kajaria Premium Italian Tiles upto Rs. 100/-"),
        inc("f-master", "Master Bedroom", "Kajaria Premium Italian Tiles upto Rs. 80/-"),
        inc("f-bedrooms", "Other Bedrooms", "Kajaria Premium Italian Tiles upto Rs. 80/-"),
        inc("f-tread", "Staircase Tread (steps) – CC001", "Granite Stone of Rs. 130/-"),
        inc("f-riser", "Staircase Riser (steps)", "Same as Living Flooring"),
        inc("f-balcony", "Balcony", "Antiskid Floor Tiles of Rs. 50"),
        inc("f-parking", "Parking Area", "Heavy Duty Floor Tiles of Rs. 50"),
        inc("f-terrace", "Terrace Area", "Tiles upto Rs. 40"),
      ],
    },
    {
      id: "bathrooms",
      no: "4",
      title: "Bathrooms",
      lines: [
        inc("b-value", "VALUE: CP Fittings, Sanitary ware & Granite Counter", "Rs. 40,000/-"),
        inc("b-count", "Number of bathrooms", "1 bathroom each room included"),
        nt("b-powder", "Powder Room", "Non Tendered (NT)"),
        inc("b-fittings", "Bathroom Fittings", "Jaquar/Kohler"),
        inc("b-sanitary", "Sanitary Ware", "Jaquar/Kohler"),
        inc("b-dado", "Vitrified: Wall Dado value", "Rs. 75/sq. ft."),
        inc("b-floor", "Flooring - Kajaria Premium/Natural Stones", "Rs. 60/sq. ft."),
        nt("b-tub", "Bath Tub – NT*", "Kohler/Jaquar - to be charged extra (Optional)"),
      ],
    },
    {
      id: "doors-windows",
      no: "6",
      title: "Doors & Windows (20% of BUA)",
      lines: [
        inc("w-windows", "Total Openings of Windows (percentage of built-up)", "10%"),
        inc("w-doors", "Total Openings of Doors (percentage of built-up)", "10%"),
        inc("w-track", "2.5/3.0 track with mosquito mesh", "White UPVC (German Brand)"),
        inc(
          "w-main-door",
          "Main Door - 4ft x 8ft/Architect’s Advice",
          "35mm Teak Wood door (Flush/Veneer) - Rs. 60,000/- Including frames, fittings & Lock (Godrej)",
        ),
        inc("w-bedroom-doors", "Bedroom Doors - Architect’s Advice", "32mm Hard Board Doors of Rs. 15,000/- Including frames, fittings & Lock"),
        inc("w-bath-door", "Bathroom Door - Architect’s Advice", "WPC heavy duty 25mm doors"),
        inc("w-main-frame", "Main Door Frame Specs", "6\"x4\" Teak Wood frame"),
        inc("w-bedroom-frame", "Bedroom doors Frame Specs", "5\"x2.5\" Salwood frame/Woody NFC Frames (Upgrade)"),
        inc("w-bath-frame", "Bathroom doors Frame Specs", "4\"x2.5\" WPC frame/Woody NFC Frames (Upgrade)"),
        inc("w-lock", "Main Door Lock – Godrej", "Model – Godrej DC4454"),
        inc("w-chajja", "Window Shades (Chajja)", "1 feet x 6\" thick (Architect’s Advice)"),
      ],
    },
    {
      id: "kitchen",
      no: "7",
      title: "Kitchen",
      lines: [
        inc("k-sink", "Kitchen Sink Drain Point", "Included"),
        inc("k-faucet", "Kitchen Faucet Point", "Included"),
        inc("k-ro", "RO Point", "Included"),
        inc("k-dado", "Kitchen Wall dado", "As per chosen interior: Part of interior project"),
        inc("k-slab", "Kitchen Slab, sink & faucet", "As per chosen interior: Part of interior project"),
        extra("k-utility", "Utility", "Architect’s Advice (Charged on actuals)"),
        inc("k-lpg", "Provision for LPG", "Provided"),
      ],
    },
    {
      id: "painting",
      no: "8",
      title: "Painting",
      lines: [
        inc("p-putty", "Internal Wall Putty", "Birla Wall Putty"),
        inc("p-int-primer", "Internal Wall Primer", "1 coat"),
        inc("p-int-paint", "Internal Wall Paint", "2 coats Premium Emulsion (Asian) – L146"),
        inc("p-ext-primer", "External Wall Primer", "1 coat"),
        inc("p-ext-paint", "External Wall Paint", "2 coats Asian Apex Ultima – As per elevation"),
        inc("p-doors", "Internal Doors (Bathroom & bedrooms)", "Primer+ Enamel Paint (Asian)"),
        inc("p-main-door", "Main Door", "Wood Polish/Architect Advise"),
      ],
    },
    {
      id: "electrical",
      no: "9",
      title: "Electrical",
      lines: [
        inc("e-load", "Electrical Engineering for Villa Load", "6 KV"),
        inc("e-wires", "Wires", "Finolex /Panasonic Anchor"),
        inc("e-switches", "Switches", "Anchor Roma Urban – White"),
        inc("e-room", "Points per Room"),
        inc("e-hall", "Points in Hall"),
        inc("e-kitchen", "Points in Kitchen & Dinning"),
        inc("e-terrace", "Points in Terrace & Parking"),
        inc("e-lan", "LAN Wiring provision", "Included"),
        inc("e-ups", "Provision for UPS", "Included"),
        inc("e-solar", "Provision for Solar wiring", "Included"),
        inc("e-earthing", "Earthing Pit", "Included"),
        inc("e-mcb", "MCB Board", "Le-Grand/Indoasian/ABB"),
        inc("e-pump", "Water Pump Provision", "Included"),
      ],
    },
    {
      id: "misc",
      no: "10",
      title: "Miscellaneous",
      lines: [
        inc("m-waterproofing", "Water Proofing", "Brush Bond Fosroc & Dr. Fixit"),
        inc("m-termite", "Termite/Pest Control Treatment", "Provided: As per industry standard"),
        extra("m-sump", "Underground Water Sump - 6000 ltrs", "RCC roof with Block Masonry & water proofing"),
        extra("m-elevation", "Front Elevation", "Client’s Choice (Extra: Chargeable)"),
        extra("m-wall-front", "Compound Wall: Front Elevation", "Client’s Choice (Extra: Chargeable)"),
        extra("m-wall", "Compound Wall: Setback", "6 inch blocks wall of 5 ft height from the plinth beam bottom level."),
        extra("m-landscaping", "Setback Landscaping", "Mexican Grass + Pavement Blocks (for water percolation)"),
        extra("m-gate", "Main Gate – Made of mild steel(MS)", "60 sq. ft. upto value of Rs. 35,000/- (Including Painting)"),
        inc("m-tank", "Overhead Water Tank - 2000 ltrs", "Included"),
        inc("m-railing", "Staircase Hand Railing", "MS straight pipe section & teakwood /Architect's Advise"),
        inc("m-plumbing", "Plumbing - PVC pipes", "Supreme/Ashirvad/Astral"),
        inc("m-ext-plumbing", "External Plumbing Points", "1 in terrace & 1 near parking"),
        inc("m-ev", "EV Charging Points", "One point in Car Park"),
        nt("m-handwash", "Common Hand Wash – NT*", "Jaquar/Kohler - (Optional)"),
        nt("m-bathtub", "Bath Tub – NT*", "Kohler/Jaquar - (Optional)"),
        nt("m-grills", "Window Grills – NT*", "12mm MS bars/Architect’s Advise"),
        nt("m-powder", "Powder Room – NT*", "Will include a WC & Wash basin"),
        extra("m-debris", "Debris clearing, site cleaning, site management", "To be charged on actuals"),
      ],
    },
  ],
  notes: [GENERIC_NOTE, ntNote(25, true)],
  footer: FOOTER,
};

// ---- CB8H12_2026: 8-inch cement block, Rs. 2600 + applicable taxes ----

const cb8: SpecSheet = {
  id: "cb8",
  code: "CB8H12_2026",
  name: "8-inch cement block",
  title: "Poetry 2026 | Concrete Block Specs for Premium Poetry Villa",
  rate: 2600,
  category: "city-villa",
  designFee: { perSqFt: 300, additional: false, afterThreeOptions: 200 },
  ntMargin: 20,
  sections: [
    {
      id: "design",
      no: "1",
      title: "Professional Architectural Planning & Design: Rs. 300/sq. ft.",
      note: CB8_OPTIONS,
      lines: [
        inc("d-3d", "3D Modeling & designing on Google Sketch Up"),
        inc("d-2d", "2D Floor Plan on Auto CAD"),
        inc("d-drawings", "Structural Design, basic Plumbing & Electrical Drawing"),
        inc("d-elevation", "Front Elevation – as in approved 3D model"),
        inc("d-railing", "Staircase railing detailing"),
        inc("d-pdf", "All the designs will be provided in non-editable PDF format"),
      ],
    },
    {
      id: "structure",
      no: "2",
      title: "Structure",
      lines: [
        inc("s-aggregates", "Aggregates", "20mm & 40 mm"),
        inc("s-steel", "Steel", "Premium Primary Steel Fe-550D/Fe-500D"),
        inc("s-rcc", "RCC Design Mix", "M25 - 25 Mpa 3625 psi"),
        inc("s-cement-structure", "Cement - Structural Works", "53 Grade OPC"),
        inc("s-cement-plaster", "Cement - Plastering Works", "43 Grade OPC"),
        inc("s-outer-blocks", "Blocks - Outer Walls (High-pressure Compressed)", "8 inches Hydraulic High Compression Concrete Blocks"),
        inc("s-inner-blocks", "Blocks - Inner Walls (High-pressure Compressed)", "4 inches Concrete Blocks"),
        inc("s-footing-depth", "Footing Depth", "6 feet"),
        inc("s-footing-pit", "Footing Pit Size", "5 x 5 Feet"),
        inc("s-plinth", "Plinth Height", "2.5 feet/Architect's Advise"),
        inc("s-lintel", "Lintel Height", "8 feet"),
        inc("s-floor-height", "Floor to Floor height", "12 feet/Architect's Advise"),
      ],
    },
    {
      id: "flooring",
      no: "3",
      title: "Flooring (Rates in Rs/sq. ft.)",
      lines: [
        inc("f-living", "Living & Family Area", "Kajaria Premium Italian Tiles upto Rs. 120/-"),
        inc("f-master", "Master Bedroom", "Kajaria Premium Italian Tiles upto Rs. 80/-"),
        inc("f-bedrooms", "Other Bedrooms", "Kajaria Premium Italian Tiles upto Rs. 80/-"),
        inc("f-tread", "Staircase Tread (steps) – CC001", "Granite Stone of Rs. 130/-"),
        inc("f-riser", "Staircase Riser (steps)", "Same as Living Flooring"),
        inc("f-balcony", "Balcony", "Antiskid Floor Tiles of Rs. 60/-"),
        inc("f-parking", "Parking Area", "Heavy Duty Floor Tiles of Rs. 60/-"),
        inc("f-terrace", "Terrace Area", "Tiles upto Rs. 40/-"),
      ],
    },
    {
      id: "bathrooms",
      no: "4",
      title: "Bathrooms",
      lines: [
        inc("b-value", "VALUE: CP Fittings, Sanitary ware & Granite Counter", "Rs. 50,000/-"),
        inc("b-count", "Number of bathrooms", "1 bathroom each room included"),
        nt("b-powder", "Powder Room", "Non Tendered (NT)"),
        inc("b-fittings", "Bathroom Fittings", "Jaquar"),
        inc("b-sanitary", "Sanitary Ware", "Jaquar"),
        inc("b-dado", "Vitrified: Wall Dado value", "Rs. 80/sq. ft."),
        inc("b-floor", "Flooring - Kajaria Premium/Natural Stones", "Rs. 60/sq. ft."),
        nt("b-tub", "Bath Tub – NT*", "Kohler/Jaquar - to be charged extra (Optional)"),
      ],
    },
    {
      id: "doors-windows",
      no: "5",
      title: "Doors & Windows (20% of BUA)",
      lines: [
        inc("w-windows", "Total Openings of Windows (percentage of built-up)", "10%"),
        inc("w-doors", "Total Openings of Doors (percentage of built-up)", "10%"),
        inc("w-track", "2.5/3.0 track with mosquito mesh", "White UPVC (German Brand)"),
        inc(
          "w-main-door",
          "Main Door - 4ft x 8ft/Architect’s Advice",
          "38mm Teak Wood door (Flush/Veneer) - Rs. 70,000/- Including frames, fittings & Lock (Godrej)",
        ),
        inc("w-bedroom-doors", "Bedroom Doors - Architect’s Advice", "32mm Hard Board Doors of Rs. 15,000/- Including frames, fittings & Lock"),
        inc("w-bath-door", "Bathroom Door - Architect’s Advice", "WPC heavy duty 25mm doors"),
        inc("w-main-frame", "Main Door Frame Specs", "6\"x4\" Teak Wood frame"),
        inc("w-bedroom-frame", "Bedroom doors Frame Specs", "5\"x2.5\" Salwood frame/Woody NFC Frames (Upgrade)"),
        inc("w-bath-frame", "Bathroom doors Frame Specs", "4\"x2.5\" WPC frame/Woody NFC Frames (Upgrade)"),
        inc("w-chajja", "Window Shades (Chajja)", "1 feet x 6\" thick (Architect’s Advice)"),
      ],
    },
    {
      id: "kitchen",
      no: "6",
      title: "Kitchen",
      lines: [
        inc("k-sink", "Kitchen Sink Drain Point", "Included"),
        inc("k-faucet", "Kitchen Faucet Point", "Included"),
        inc("k-ro", "RO Point", "Included"),
        inc("k-dado", "Kitchen Wall dado", "As per chosen interior: Part of interior project"),
        inc("k-slab", "Kitchen Slab, sink & faucet", "As per chosen interior: Part of interior project"),
        extra("k-utility", "Utility", "Architect’s Advice (Charged on actuals)"),
        inc("k-lpg", "Provision for LPG", "Provided"),
      ],
    },
    {
      id: "painting",
      no: "7",
      title: "Painting",
      lines: [
        inc("p-putty", "Internal Wall Putty", "Birla Wall Putty"),
        inc("p-int-primer", "Internal Wall Primer", "1 coat"),
        inc("p-int-paint", "Internal Wall Paint", "2 coats Premium Emulsion (Asian) – L146"),
        inc("p-ext-primer", "External Wall Primer", "1 coat"),
        inc("p-ext-paint", "External Wall Paint", "2 coats Asian Apex Ultima – As per elevation"),
        inc("p-doors", "Internal Doors (Bathroom & bedrooms)", "Primer+ Enamel Paint (Asian)"),
        inc("p-main-door", "Main Door", "Wood Polish/Architect Advise"),
      ],
    },
    {
      id: "electrical",
      no: "8",
      title: "Electrical",
      lines: [
        inc("e-load", "Electrical Engineering for Villa Load", "6 KV"),
        inc("e-wires", "Wires", "Finolex /Panasonic Anchor"),
        inc("e-switches", "Switches", "Panasonic Anchor Roma Urban - White"),
        inc("e-room", "Points per room", "Ceiling – 04 light points; Wall – 1 wall point; Ceiling fan – 01 point"),
        inc("e-lan", "LAN Wiring provision", "Included"),
        inc("e-ups", "Provision for UPS", "Included"),
        inc("e-solar", "Provision for Solar wiring", "Included"),
        inc("e-earthing", "Earthing Pit", "Included"),
        inc("e-mcb", "MCB Board", "Le-Grand/Indoasian/ABB"),
        inc("e-pump", "Water Pump Provision", "Included"),
      ],
    },
    {
      id: "misc",
      no: "9",
      title: "Miscellaneous",
      lines: [
        inc("m-waterproofing", "Water Proofing", "Brush Bond Fosroc & Dr. Fixit"),
        inc("m-termite", "Termite/Pest Control Treatment", "Provided: As per industry standard"),
        extra("m-sump", "Underground Water Sump - 6000 ltrs", "RCC roof with Block Masonry & water proofing"),
        extra("m-elevation", "Front Elevation", "Client’s Choice (Extra: Chargeable)"),
        extra("m-wall-front", "Compound Wall: Front Elevation", "Client’s Choice (Extra: Chargeable)"),
        extra("m-wall", "Compound Wall", "6 inch blocks wall of 5 ft height from the plinth beam bottom level."),
        extra("m-landscaping", "Setback Landscaping", "Mexican Grass + Pavement Blocks (for water percolation)"),
        extra("m-gate", "Main Gate – Made of mild steel (MS)", "60 sq. ft. upto value of Rs. 35,000/- (Including Painting)"),
        inc("m-tank", "Overhead Water Tank - 2000 ltrs", "Included"),
        inc("m-railing", "Staircase Hand Railing", "MS straight pipe section & teakwood /Architect's Advise"),
        inc("m-plumbing", "Plumbing - PVC pipes", "Supreme/Ashirvad/Astral"),
        inc("m-ext-plumbing", "External Plumbing Points", "1 in terrace & 1 near parking"),
        inc("m-ev", "EV Charging Points", "One point in Car Park"),
        nt("m-handwash", "Hand Wash – NT*", "Jaquar/Kohler - (Optional)"),
        nt("m-bathtub", "Bath Tub – NT*", "Kohler/Jaquar - (Optional)"),
        nt("m-grills", "Window Grills – NT*", "12mm MS bars/Architect’s Advise"),
        nt("m-powder", "Powder Room – NT*", "Will include a WC & Wash basin"),
        extra("m-debris", "Debris clearing, site cleaning, site management", "To be charged on actuals (varies from site-to-site)"),
      ],
    },
  ],
  notes: [GENERIC_NOTE, ntNote(20, true)],
  footer: FOOTER,
};

// ---- EB6H11 Poetry Earth 2026: 6-inch earth block, Rs. 3500 per sq ft + applicable taxes ----

function earthSections(outerBlocks: string, floorHeight: string): SpecSection[] {
  return [
    {
      id: "design",
      no: "01",
      title: "Professional Architectural Planning & Design: Rs.400/sq. ft. additional",
      note: EB_OPTIONS,
      lines: [
        inc("d-pdf", "All the designs will be provided in non-editable PDF format"),
        inc("d-2d", "2D Floor Plan on Auto CAD"),
        inc("d-structural", "Structural Design"),
        inc("d-drawings", "Plumbing Drawing & Electrical Drawing"),
        inc("d-3d", "3D Modeling & Elevation designing on Google Sketch Up"),
      ],
    },
    {
      id: "structure",
      no: "02",
      title: "Structure",
      lines: [
        inc("s-aggregates", "Aggregates", "20 mm & 40 mm"),
        inc("s-steel", "Steel", "Premium Primary Steel Fe-550D/Fe-500D"),
        inc("s-rcc", "RCC Design Mix", "M25 - 25 Mpa 3625 psi"),
        inc("s-cement-structure", "Cement - Structural Works", "53 Grade OPC"),
        inc("s-cement-plaster", "Cement - Plastering Works", "43 Grade OPC"),
        inc("s-outer-blocks", "Blocks - Outer Walls", outerBlocks),
        inc("s-inner-blocks", "Blocks - Inner Walls", "3x4 inches Compressed Stabilized Earth Blocks"),
        inc("s-footing-depth", "Footing Depth", "6 feet"),
        inc("s-footing-pit", "Footing Pit Size", "5 x 5 Feet"),
        inc("s-plinth", "Plinth Height", "Upto 2.5 feet/Architect's Advise"),
        inc("s-lintel", "Lintel Height", "8 feet(optional with additional charges)"),
        inc("s-floor-height", "Floor to Floor height", floorHeight),
      ],
    },
    {
      id: "kitchen",
      no: "03",
      title: "Kitchen",
      lines: [
        inc("k-plumbing", "Kitchen Plumbing points & drainage", "Included"),
        inc("k-utility-plumbing", "Utility Plumbing points & drainage", "Included"),
        inc("k-ro", "RO Point", "Included"),
        inc("k-lpg", "Provision for LPG", "Included"),
        inc("k-sink", "Kitchen Sink", "Part of Interior Works"),
        inc("k-faucet", "Main Sink Faucet", "Part of Interior Works"),
      ],
    },
    {
      id: "bathrooms",
      no: "04",
      title: "Bathrooms",
      lines: [
        inc("b-value", "Value of CP Fittings, Sanitary ware & washbasin counter", "Rs. 50,000 per bathroom"),
        inc("b-count", "Number of bathrooms", "1 bathroom each room included"),
        nt("b-powder", "Powder Room", "Non Tendered (NT)"),
        inc("b-door", "Bathroom Door", "WPC heavy duty 25mm doors"),
        inc("b-fittings", "Bathroom Fittings", "Kohler or equivalent"),
        inc("b-sanitary", "Sanitary Ware", "Kohler or equivalent"),
        inc("b-dado", "Vitrified: Wall Dado value", "Natural Granite/Natural Stone"),
        inc("b-floor", "Flooring - Natural Stones", "Kota/Sadarahalli Stones"),
      ],
    },
    {
      id: "doors-windows",
      no: "05",
      title: "Doors & Windows (20% of BUA)",
      lines: [
        inc("w-windows", "Total Openings of Windows (percentage of built-up)", "10%"),
        inc("w-doors", "Total Openings of Doors (percentage of built-up)", "10%"),
        inc("w-track", "Window: 2.5/3.0 track with mosquito mesh", "Wooden Finish UPVC (German Brand)"),
        inc("w-main-door", "Main Door - 4ft x 8ft/Architect’s Advice", "38mm Teak Wood door (Flush/Veneer) - Rs. 60,000/- Including frames & fittings"),
        inc("w-bedroom-doors", "Bedroom Doors - Architect’s Advice", "32mm Hard Board Doors of Rs. 15,000/- Including frames & fittings"),
        inc("w-bath-door", "Bathroom Door - Architect’s Advice", "WPC heavy duty 25mm doors"),
        inc("w-main-frame", "Main Door Frame Specs", "6\"x4\" Teak Wood frame"),
        inc("w-bedroom-frame", "Bedroom doors Frame Specs", "5\"x2.5\" Salwood frame/Woody NFC Frames (Upgrade)"),
        inc("w-bath-frame", "Bathroom doors Frame Specs", "4\"x2.5\" WPC frame/Woody NFC Frames (Upgrade)"),
      ],
    },
    {
      id: "flooring",
      no: "06",
      title: "Flooring",
      lines: [
        inc("f-living", "Living & Family Area", "Kota Stone (Pre-Polished)"),
        inc("f-kitchen", "Kitchen", "Kota Stone (Pre-Polished)"),
        inc("f-master", "Master Bedroom", "Wooden Floor upto Rs. 120"),
        inc("f-bedrooms", "Other Bedrooms", "Kota Stone (Pre-polished)"),
        inc("f-steps", "Staircase Steps", "Kota/Kadappa Stone/Granite – As per design requirement"),
        inc("f-utility", "Utility", "Terracotta/Sadarahalli Tiles/Kota Semi-polished"),
        inc("f-balcony", "Balcony & Open Area around house", "Terracotta/Sadarahalli Tiles/Kota – Semi Polished"),
        inc("f-terrace", "Terrace Area", "Plain Cement Floor with Waterproofing"),
        inc("f-parking", "Parking Area", "Pavement Blocks with jelly/grass"),
      ],
    },
    {
      id: "finishes",
      no: "07",
      title: "Wall Finishes",
      lines: [
        inc("p-putty", "Plastered Area: Internal Wall Putty", "JK/Birla Wall Putty + Primer+ Premium Emulsion (Asian/Dulux)"),
        inc("p-unplastered", "Un-plastered Area", "Exposed raw finish"),
        inc("p-ext", "External Wall", "Exposed with protective waterproof coating"),
        inc("p-steel", "MS Steel Paint", "Primer+ Enamel Paint (Asian/Dulux)"),
      ],
    },
    {
      id: "electrical",
      no: "08",
      title: "Electrical",
      lines: [
        inc("e-load", "Electrical Engineering for Villa Load", "6 KV"),
        inc("e-wires", "Wires", "Polycab/Finolex/Anchor"),
        inc("e-switches", "Switches", "Schneider/Anchor/Norsis"),
        inc("e-lan", "LAN Wiring provision", "Provided: on every floor"),
        inc("e-ups", "Provision for UPS", "Included"),
        inc("e-earthing", "Earthing Pit", "Included"),
        inc("e-mcb", "MCB Board", "Le-Grand/ABB"),
      ],
    },
    {
      id: "misc",
      no: "09",
      title: "Miscellaneous",
      lines: [
        inc("m-waterproofing", "Water Proofing", "Brush Bond Fosroc & Dr. Fixit"),
        inc("m-termite", "Termite/Pest Control Treatment", "Provided: As per industry standard"),
        extra("m-elevation", "Front Elevation", "Architect's advise: Extra: Chargeable as per design"),
        extra("m-sump", "Underground Water Sump - 6000 ltrs", "RCC roof with Block Masonry & triple layer water proofing"),
        inc("m-recharge", "Rain Water Recharge Pit", "1.5/2 feet diameter rings upto 6 feet"),
        extra("m-wall", "Compound Wall", "6 inch blocks wall of 5 ft height from the plinth beam bottom level."),
        extra("m-landscaping", "Setback Landscaping", "Mexican Grass + Payment Blocks(for water percolation)"),
        extra("m-gate", "Main Gate – Made of mild steel(MS)", "60 sq. ft. upto value of Rs. 60,000/-"),
        inc("m-tank", "Overhead Water Tank - 2000 ltrs", "Included"),
        inc("m-railing", "Staircase Hand Railing", "Teakwood & MS /Architect's Advise"),
        inc("m-plumbing", "Plumbing - PVC pipes", "Supreme/Ashirvad/Astral"),
        inc("m-ev", "EV Charging Points", "One point in Car Park"),
        nt("m-handwash", "Hand Wash – NT*", "Jaquar/Cera fittings (Optional with extra cost)"),
        nt("m-terrace", "Terrace Area – NT*", "Optional (To be charged extra on actuals)"),
        nt("m-bathtub", "Bath Tub – NT*", "Kohler/Jaquar - to be charged extra (Optional)"),
        nt("m-grills", "Window Grills – NT*", "12mm MS bars/Architect’s Advise"),
        nt("m-debris", "Debris clearing, site cleaning, site management – NT*", "To be charged on actuals"),
      ],
    },
  ];
}

const eb6: SpecSheet = {
  id: "eb6",
  code: "EB6H11_2026",
  name: "6-inch eco block",
  title: "Poetry 2026 | Specs for Poetry Eco Villa – Urban Earth",
  rate: 3500,
  category: "eco",
  designFee: { perSqFt: 400, additional: true, afterThreeOptions: 300 },
  ntMargin: 20,
  sections: earthSections("6 inches Compressed Stabilized Earthen Blocks", "11 feet/Architect's Advise"),
  notes: [GENERIC_NOTE, ntNote(20, false)],
  footer: FOOTER,
};

// ---- Not received yet: seeded for the admin to correct ----

/** The EB6H11 sheet with 8-inch outer walls and 12 ft floors, at EB6 + the ₹300 step between CB6 and CB8. */
const eb8: SpecSheet = {
  ...eb6,
  id: "eb8",
  code: "EB8H12_2026",
  name: "8-inch eco block",
  rate: 3800,
  sections: earthSections("8 inches Compressed Stabilized Earthen Blocks", "12 feet/Architect's Advise"),
  basis: "Sheet not received: EB6H11 with 8-inch earth blocks for the outer walls and 12 ft floor to floor, at ₹3,800 (EB6 plus the ₹300 step from CB6 to CB8).",
};

/** The CB6H11 sheet at the farmhouse template's rate. */
const farmhouse: SpecSheet = {
  ...cb6,
  id: "farmhouse",
  code: "FH6H11_2026",
  name: "Farmhouse",
  title: "Poetry 2026 | Specs for Poetry Farmhouse",
  rate: 2400,
  category: "farmhouse",
  sections: cb6.sections,
  basis: "Sheet not received: CB6H11_2026 as the base, at the farmhouse template rate of ₹2,400.",
};

/** The five sheets as Poetry sent them (or as seeded), before any change the admin makes. */
export const SPEC_SHEETS: Record<SpecId, SpecSheet> = { cb6, cb8, eb6, eb8, farmhouse };

/** A deep copy, safe to change. */
export function copySheet(sheet: SpecSheet): SpecSheet {
  return {
    ...sheet,
    designFee: { ...sheet.designFee },
    sections: sheet.sections.map((s) => ({ ...s, lines: s.lines.map((l) => ({ ...l })) })),
    notes: [...sheet.notes],
  };
}

/** A line and the section it sits in, or undefined. */
export function findLine(sheet: SpecSheet, lineId: string): { section: SpecSection; line: SpecLine } | undefined {
  for (const section of sheet.sections) {
    const line = section.lines.find((l) => l.id === lineId);
    if (line) return { section, line };
  }
  return undefined;
}
