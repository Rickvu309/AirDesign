import { allowance } from "@airdesign/usage"

export type AiraLimits = { readonly allowance: number; readonly countries: boolean; readonly ceiling?: number }

const hostedCeiling = 200 * 1_000_000_000

export const hostedLimits: AiraLimits = { allowance, countries: true, ceiling: hostedCeiling }

export function capOf(settings: { readonly limits?: AiraLimits } | undefined): number {
  return (settings?.limits ?? hostedLimits).allowance
}

export function ceilingOf(settings: { readonly limits?: AiraLimits } | undefined): number {
  return (settings?.limits ?? hostedLimits).ceiling ?? Number.POSITIVE_INFINITY
}

const newcomerShare = 0.25

export function newcomerCeilingOf(settings: { readonly limits?: AiraLimits } | undefined): number {
  return Math.floor(ceilingOf(settings) * newcomerShare)
}

const supportedCountries: ReadonlySet<string> = new Set(
  (
    "AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CO KM CG CD " +
    "CR CI HR CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID " +
    "IQ IE IL IT JM JP JO KZ KE KI KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA " +
    "MZ NA NR NP NL NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT QA RO RW KN LC VC WS SM ST SA SN RS SC SL SG " +
    "SK SI SO SB ZA KR SS ES LK SD SR SE CH TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VN ZM ZW " +
    "PR GU VI AS MP UM GP MQ RE GF YT PM NC PF WF BL MF TF GI BM KY VG AI MS TC FK SH IO PN GG JE IM GS GL FO AW CW " +
    "SX BQ CK NU TK CX CC NF HM SJ BV AX"
  ).split(" "),
)

export function airaOffered(country: string | string[] | undefined): boolean {
  return typeof country === "string" && supportedCountries.has(country.toUpperCase())
}
