// Dataset dei paesi con continente (nomi in italiano).
// Serve per calcolare la % di esplorazione per continente: paesi visitati / paesi totali del continente.
import type { Continent } from '@/types'

export interface Country {
  code: string
  name: string
  continent: Continent
}

const RAW: Record<Continent, string> = {
  EU:
    'AL:Albania,AD:Andorra,AT:Austria,BY:Bielorussia,BE:Belgio,BA:Bosnia ed Erzegovina,BG:Bulgaria,HR:Croazia,CY:Cipro,CZ:Cechia,' +
    'DK:Danimarca,EE:Estonia,FI:Finlandia,FR:Francia,DE:Germania,GR:Grecia,HU:Ungheria,IS:Islanda,IE:Irlanda,IT:Italia,LV:Lettonia,' +
    'LI:Liechtenstein,LT:Lituania,LU:Lussemburgo,MT:Malta,MD:Moldavia,MC:Monaco,ME:Montenegro,NL:Paesi Bassi,MK:Macedonia del Nord,' +
    'NO:Norvegia,PL:Polonia,PT:Portogallo,RO:Romania,RU:Russia,SM:San Marino,RS:Serbia,SK:Slovacchia,SI:Slovenia,ES:Spagna,SE:Svezia,' +
    'CH:Svizzera,UA:Ucraina,GB:Regno Unito,VA:Città del Vaticano',
  AS:
    'AF:Afghanistan,AM:Armenia,AZ:Azerbaigian,BH:Bahrein,BD:Bangladesh,BT:Bhutan,BN:Brunei,KH:Cambogia,CN:Cina,GE:Georgia,IN:India,' +
    'ID:Indonesia,IR:Iran,IQ:Iraq,IL:Israele,JP:Giappone,JO:Giordania,KZ:Kazakistan,KW:Kuwait,KG:Kirghizistan,LA:Laos,LB:Libano,' +
    'MY:Malesia,MV:Maldive,MN:Mongolia,MM:Myanmar,NP:Nepal,KP:Corea del Nord,OM:Oman,PK:Pakistan,PH:Filippine,QA:Qatar,' +
    'SA:Arabia Saudita,SG:Singapore,KR:Corea del Sud,LK:Sri Lanka,SY:Siria,TJ:Tagikistan,TH:Thailandia,TL:Timor Est,TR:Turchia,' +
    'TM:Turkmenistan,AE:Emirati Arabi Uniti,UZ:Uzbekistan,VN:Vietnam,YE:Yemen',
  AM:
    'CA:Canada,US:Stati Uniti,MX:Messico,BZ:Belize,CR:Costa Rica,SV:El Salvador,GT:Guatemala,HN:Honduras,NI:Nicaragua,PA:Panama,' +
    'AG:Antigua e Barbuda,BS:Bahamas,BB:Barbados,CU:Cuba,DM:Dominica,DO:Repubblica Dominicana,GD:Grenada,HT:Haiti,JM:Giamaica,' +
    'KN:Saint Kitts e Nevis,LC:Santa Lucia,VC:Saint Vincent e Grenadine,TT:Trinidad e Tobago,AR:Argentina,BO:Bolivia,BR:Brasile,' +
    'CL:Cile,CO:Colombia,EC:Ecuador,GY:Guyana,PY:Paraguay,PE:Perù,SR:Suriname,UY:Uruguay,VE:Venezuela',
  OC:
    'AU:Australia,FJ:Figi,KI:Kiribati,MH:Isole Marshall,FM:Micronesia,NR:Nauru,NZ:Nuova Zelanda,PW:Palau,PG:Papua Nuova Guinea,' +
    'WS:Samoa,SB:Isole Salomone,TO:Tonga,TV:Tuvalu,VU:Vanuatu',
  AF:
    'DZ:Algeria,AO:Angola,BJ:Benin,BW:Botswana,BF:Burkina Faso,BI:Burundi,CV:Capo Verde,CM:Camerun,CF:Rep. Centrafricana,TD:Ciad,' +
    'KM:Comore,CG:Rep. del Congo,CD:RD del Congo,CI:Costa d\'Avorio,DJ:Gibuti,EG:Egitto,GQ:Guinea Equatoriale,ER:Eritrea,SZ:Eswatini,' +
    'ET:Etiopia,GA:Gabon,GM:Gambia,GH:Ghana,GN:Guinea,GW:Guinea-Bissau,KE:Kenya,LS:Lesotho,LR:Liberia,LY:Libia,MG:Madagascar,' +
    'MW:Malawi,ML:Mali,MR:Mauritania,MU:Mauritius,MA:Marocco,MZ:Mozambico,NA:Namibia,NE:Niger,NG:Nigeria,RW:Ruanda,' +
    'ST:São Tomé e Príncipe,SN:Senegal,SC:Seychelles,SL:Sierra Leone,SO:Somalia,ZA:Sudafrica,SS:Sud Sudan,SD:Sudan,TZ:Tanzania,' +
    'TG:Togo,TN:Tunisia,UG:Uganda,ZM:Zambia,ZW:Zimbabwe',
}

export const CONTINENTS: { key: Continent; label: string }[] = [
  { key: 'EU', label: 'Europa' },
  { key: 'AS', label: 'Asia' },
  { key: 'AM', label: 'America' },
  { key: 'OC', label: 'Oceania' },
  { key: 'AF', label: 'Africa' },
]

export const COUNTRIES: Country[] = (Object.keys(RAW) as Continent[]).flatMap((continent) =>
  RAW[continent].split(',').map((pair) => {
    const [code, name] = pair.split(':')
    return { code, name, continent }
  }),
)

export const COUNTRY_BY_CODE: Record<string, Country> = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]))

export const COUNTRIES_SORTED = [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name, 'it'))

export const COUNTRIES_PER_CONTINENT: Record<Continent, number> = COUNTRIES.reduce(
  (acc, c) => ({ ...acc, [c.continent]: (acc[c.continent] || 0) + 1 }),
  {} as Record<Continent, number>,
)

/** Emoji bandiera dal codice ISO (indicatori regionali Unicode). */
export const flag = (code: string) =>
  code.length === 2 ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '🏳️'
