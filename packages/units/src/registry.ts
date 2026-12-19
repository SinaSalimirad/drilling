// NIST SP 811 B.8 and Handbook 44 Appendix C. Derive compound scales from
// definitions instead of chaining rounded entries from conversion tables.
export const METRES_PER_FOOT = 0.3048
const inch = 0.0254
const gallon = 231 * inch ** 3
const barrel = 42 * gallon
const pound = 0.45359237
const poundForce = pound * 9.80665
const psi = poundForce / inch ** 2
const foot = METRES_PER_FOOT

// canonical = value / scale + offset. A scale counts display units per canonical unit.
function unit(id: string, symbol: string, label: string, scale = 1, offset = 0) {
  return { id, symbol, label, scale, offset }
}
type Unit = ReturnType<typeof unit>
function quantity<const K extends string>(
  key: K,
  label: string,
  group: string,
  canonical: Unit,
  si: Unit,
  us = canonical,
  extra: Unit[] = [],
  precision = 2,
) {
  return {
    key,
    label,
    group,
    canonical: canonical.id,
    precision,
    presets: { oilfield: canonical.id, si: si.id, us_customary: us.id },
    units: [
      canonical,
      ...(si === canonical ? [] : [si]),
      ...(us === canonical ? [] : [us]),
      ...extra,
    ],
  }
}
export const MD_UNIT = "ft"
export const DEPTH_UNITS = [MD_UNIT, "m"] as const
const strokes = unit("strokes/min", "strokes/min", "Strokes per minute")
const percent = unit("%", "%", "Percent", 100)
export const registry = [
  quantity(
    "depth",
    "Depth / length",
    "Geometry",
    unit(MD_UNIT, "ft", "Foot"),
    unit(DEPTH_UNITS[1], "m", "Metre", foot),
  ),
  quantity(
    "diameter",
    "Diameter",
    "Geometry",
    unit("in", "in", "Inch"),
    unit("mm", "mm", "Millimetre", inch * 1000),
  ),
  quantity(
    "volume",
    "Volume",
    "Geometry",
    unit("bbl", "bbl", "Petroleum barrel"),
    unit("m3", "m³", "Cubic metre", barrel),
    unit("us_gal", "US gal", "US liquid gallon", 42),
    [unit("L", "L", "Litre", barrel * 1000)],
  ),
  quantity(
    "capacity",
    "Capacity per length",
    "Geometry",
    unit("bbl/ft", "bbl/ft", "Barrel per foot"),
    unit("L/m", "L/m", "Litre per metre", (barrel * 1000) / foot),
    unit("us_gal/ft", "US gal/ft", "US gallon per foot", 42),
    [],
    4,
  ),
  quantity(
    "mud_density",
    "Mud density",
    "Fluids",
    unit("ppg", "ppg", "Pound per US gallon"),
    unit("kg/m3", "kg/m³", "Kilogram per cubic metre", pound / gallon),
    unit("lb/ft3", "lb/ft³", "Pound per cubic foot", foot ** 3 / gallon),
  ),
  quantity(
    "dynamic_viscosity",
    "Dynamic viscosity",
    "Fluids",
    unit("cP", "cP", "Centipoise"),
    unit("mPa.s", "mPa·s", "Millipascal second"),
  ),
  quantity(
    "kinematic_viscosity",
    "Kinematic viscosity",
    "Fluids",
    unit("cSt", "cSt", "Centistokes"),
    unit("mm2/s", "mm²/s", "Square millimetre per second"),
  ),
  quantity(
    "concentration",
    "Product concentration",
    "Fluids",
    unit("lb/bbl", "lb/bbl", "Pound per barrel"),
    unit("kg/m3", "kg/m³", "Kilogram per cubic metre", pound / barrel),
    unit("lb/us_gal", "lb/US gal", "Pound per US gallon", 1 / 42),
  ),
  quantity(
    "pressure",
    "Pressure",
    "Pressure",
    unit("psi", "psi", "Pound-force per square inch"),
    unit("kPa", "kPa", "Kilopascal", psi / 1000),
    undefined,
    [unit("bar", "bar", "Bar", psi / 100000), unit("MPa", "MPa", "Megapascal", psi / 1e6)],
  ),
  quantity(
    "pressure_gradient",
    "Pressure gradient",
    "Pressure",
    unit("psi/ft", "psi/ft", "PSI per foot"),
    unit("kPa/m", "kPa/m", "Kilopascal per metre", psi / 1000 / foot),
    undefined,
    [],
    4,
  ),
  quantity(
    "temperature",
    "Temperature",
    "Temperature",
    unit("F", "°F", "Degree Fahrenheit"),
    unit("C", "°C", "Degree Celsius", 5 / 9, 32),
  ),
  quantity(
    "temperature_difference",
    "Temperature difference",
    "Temperature",
    unit("delta_F", "Δ°F", "Fahrenheit interval"),
    unit("delta_C", "Δ°C", "Celsius interval", 5 / 9),
  ),
  quantity(
    "flow_rate",
    "Flow rate",
    "Drilling",
    unit("us_gal/min", "US gal/min", "US gallon per minute"),
    unit("L/min", "L/min", "Litre per minute", gallon * 1000),
    undefined,
    [unit("m3/min", "m³/min", "Cubic metre per minute", gallon)],
  ),
  quantity(
    "stroke_length",
    "Stroke length",
    "Drilling",
    unit("in", "in", "Inch"),
    unit("mm", "mm", "Millimetre", inch * 1000),
  ),
  quantity(
    "displacement",
    "Pump displacement",
    "Drilling",
    unit("bbl/stroke", "bbl/stroke", "Petroleum barrel per stroke"),
    unit("L/stroke", "L/stroke", "Litre per stroke", barrel * 1000),
    unit("us_gal/stroke", "US gal/stroke", "US liquid gallon per stroke", 42),
    [],
    4,
  ),
  quantity("spm", "Pump speed", "Drilling", strokes, strokes),
  {
    ...quantity(
      "efficiency",
      "Volumetric efficiency",
      "Drilling",
      unit("ratio", "1", "Dimensionless ratio"),
      percent,
    ),
    presets: { oilfield: "%", si: "%", us_customary: "%" },
  },
  quantity(
    "penetration_rate",
    "Rate of penetration",
    "Drilling",
    unit("ft/h", "ft/h", "Foot per hour"),
    unit("m/h", "m/h", "Metre per hour", foot),
  ),
  quantity(
    "power",
    "Rated power",
    "Mechanical",
    unit("hp", "hp", "Mechanical horsepower"),
    unit("kW", "kW", "Kilowatt", (550 * foot * poundForce) / 1000),
  ),
  quantity(
    "mass",
    "Mass",
    "Mechanical",
    unit("lb", "lb", "Pound"),
    unit("kg", "kg", "Kilogram", pound),
  ),
  quantity(
    "force",
    "Force",
    "Mechanical",
    unit("lbf", "lbf", "Pound-force"),
    unit("N", "N", "Newton", poundForce),
  ),
  quantity(
    "torque",
    "Torque",
    "Mechanical",
    unit("lbf.ft", "lbf·ft", "Pound-force foot"),
    unit("N.m", "N·m", "Newton metre", poundForce * foot),
  ),
] as const

export type Quantity = (typeof registry)[number]["key"]
export type Preset = keyof (typeof registry)[number]["presets"]
export function definition(key: string, id: string) {
  return registry.find((q) => q.key === key)?.units.find((u) => u.id === id)
}
export function isCompatible(key: string, id: string) {
  return !!definition(key, id)
}
