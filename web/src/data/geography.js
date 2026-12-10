// Japanese administrative geography index, location resolver, and display naming.

import { localName } from '../i18n.js';
import { RU_KIND } from '../i18n-ru.js';

export const TOKYO_ISLANDS = new Set([
  '13361', '13362', '13363', '13364', '13381', '13382', '13401', '13402', '13421',
]);

export const NORTHERN_ISLANDS = new Set([
  '01695', '01696', '01697', '01698', '01699', '01700',
]);

export const SEPARATE_ISLANDS = new Set([...TOKYO_ISLANDS, ...NORTHERN_ISLANDS]);

const PLACEHOLDER_LOCATIONS = new Set([
  '', 'undisclosed', 'unknown', 'not stated', 'n/a', 'remote', 'none', '-', '—',
  '非公開', '不明', '全国', 'japan', 'リモート', 'フルリモート', '在宅', '日本', '日本全国',
  '東日本', '西日本',
]);

const BROAD_AREA_PATTERN = /^(?:全国|日本|関東|関西|近畿|東海|中部|東北|中国|四国|九州|北陸|甲信越|首都|東名阪|東|西|南|北)(?:エリア|圏|地方|全域|各地|[（(].*[）)])?$/;

export function foldText(value) {
  return String(value ?? '').normalize('NFKC').trim().toLowerCase();
}

export function isUnknownLocation(value) {
  if (value == null) return true;
  const normalized = foldText(value);
  return PLACEHOLDER_LOCATIONS.has(normalized) || BROAD_AREA_PATTERN.test(normalized);
}

function northernIslandMeta(code) {
  if (code === '01695') return { en: 'Shikotan', ja: '色丹島' };
  if (code === '01696' || code === '01697') return { en: 'Kunashiri', ja: '国後島' };
  if (NORTHERN_ISLANDS.has(code)) return { en: 'Etorofu', ja: '択捉島' };
  return null;
}

function kindLabel(kind) {
  const labels = { city: 'City', town: 'Town', village: 'Village' };
  return labels[kind] || 'City';
}

function expandMunicipalityEntry(entry) {
  if (!Array.isArray(entry)) return entry;
  return {
    code: entry[0],
    en: entry[1],
    metro_id: entry[2],
    prefecture: entry[0].slice(0, 2),
    kind: entry[3],
    population_2020: entry[4],
    ring: entry[5] ?? null,
    ...(entry[6] ? { fill: true } : {}),
    full_ja: entry[7],
    subprefecture: entry[8],
  };
}

function expandWardEntry(entry) {
  if (!Array.isArray(entry)) return entry;
  return {
    code: entry[0],
    en: entry[1],
    ja: entry[2],
    parent_city: entry[3],
    ring: entry[4] ?? null,
    full_ja: entry[5],
  };
}

/**
 * Build the normalized geography lookup table shared by both the compact
 * startup location index and the full on-demand municipality registry.
 */
export function createGeography(lookup, names, remainders) {
  const prefectures = lookup.prefectures || names.prefectures;
  const prefByCode = new Map(prefectures.map((p) => [p.code, p]));
  const metroById = new Map(names.metros.map((m) => [m.id, m.en]));
  const coreByCode = new Map(names.cities.map((c) => [c.code, c]));
  const remainderByPref = new Map(remainders.map((r) => [r.prefecture, r]));

  const members = lookup.municipalities.map(expandMunicipalityEntry);
  const memberByCode = new Map(members.map((m) => [m.code, m]));

  const rawWards = lookup.wards
    ? lookup.wards.map(expandWardEntry)
    : members.some((m) => m.parent_city)
      ? members.filter((m) => m.parent_city)
      : names.wards || [];

  const wardsByParent = new Map();
  for (const w of rawWards) {
    const list = wardsByParent.get(w.parent_city) || [];
    list.push({ ...w, aliases: memberByCode.get(w.code)?.aliases || [] });
    wardsByParent.set(w.parent_city, list);
  }

  const rows = [];
  for (const m of members) {
    if (m.parent_city) continue;
    const pref = prefByCode.get(m.prefecture);
    if (!pref) continue;
    const core = coreByCode.get(m.code);
    const kind =
      m.kind ||
      (/-shi$/.test(m.romaji) ? 'city' : /-(cho|machi)$/.test(m.romaji) ? 'town' : 'village');
    const rest = remainderByPref.get(pref.code);

    rows.push({
      city: core?.en || m.en,
      kind,
      full_ja: m.full_ja,
      subprefecture: NORTHERN_ISLANDS.has(m.code) ? null : m.subprefecture,
      island: northernIslandMeta(m.code),
      ring: m.ring ?? null,
      ...(m.fill ? { fill: true } : {}),
      municipality_code: m.code,
      location_code: m.code,
      city_rank: core || kind === 'city' || kind === 'special-ward-aggregate' ? 3 : kind === 'town' ? 2 : 1,
      population_2020: m.population_2020 || 0,
      prefecture: pref.en,
      prefecture_code: pref.code,
      region: pref.region,
      metro_area: metroById.get(m.metro_id) || rest?.en || null,
      aliases: [
        m.code,
        m.en,
        m.ja,
        m.full_ja,
        // Avoid generating 1-character kanji stems (e.g. "関" from "関市") that match unrelated compounds like "関東エリア".
        ...(m.full_ja && m.full_ja.replace(/[市町村区]$/, '').length >= 2
          ? [m.full_ja.replace(/[市町村区]$/, '')]
          : []),
        m.romaji,
        ...(m.aliases || []),
      ].filter(Boolean),
      wards: wardsByParent.get(m.code) || [],
    });
  }

  // Add prefecture-level fallback rows (code + "000").
  const prefRows = new Map();
  for (const pref of prefectures) {
    const rest = remainderByPref.get(pref.code);
    const isPartial = pref.in_metro === 'partial' || (!pref.in_metro && rest?.metro_ids?.length);
    const prefRow = {
      city: pref.en,
      prefecture: pref.en,
      prefecture_code: pref.code,
      region: pref.region,
      municipality_code: null,
      location_code: `${pref.code}000`,
      metro_area: isPartial ? null : rest?.en || null,
      aliases: [pref.code, `${pref.code}000`, pref.ja],
      // "東京", "神奈川": the name without 都/府/県, matched only as the whole text
      // (inside longer text it would hit wards such as 福島区 in Osaka).
      short_ja: pref.ja === '北海道' ? null : pref.ja.replace(/[都府県]$/, ''),
    };
    rows.push(prefRow);
    prefRows.set(pref.code, prefRow);
  }

  // A prefecture with no remainder is wholly contained in one metro (e.g. Osaka).
  for (const pref of prefectures) {
    if (!remainderByPref.has(pref.code)) {
      const sample = rows.find((r) => r.prefecture_code === pref.code && r.municipality_code);
      if (sample) {
        prefRows.get(pref.code).metro_area = sample.metro_area;
      }
    }
  }

  // Disambiguate actual name/kind collisions within the same prefecture.
  const collisionGroups = new Map();
  for (const g of rows) {
    if (!g.municipality_code) continue;
    const key = `${g.prefecture_code}/${g.city}/${g.kind}`;
    const list = collisionGroups.get(key) || [];
    list.push(g);
    collisionGroups.set(key, list);
  }

  for (const group of collisionGroups.values()) {
    if (group.length <= 1) continue;
    for (const g of group) {
      const qualifier = g.island || g.subprefecture;
      if (!qualifier) {
        throw new Error(`Missing place qualifier for ${g.municipality_code}`);
      }
      g.qualifier = {
        en: qualifier.en,
        ja: qualifier.ja.replace(/支庁|振興局$/, ''),
      };
      g.qualifyJa = group.filter((other) => other.full_ja === g.full_ja).length > 1;
      g.aliases.push(
        `${g.city} (${g.qualifier.en})`,
        `${g.city} ${kindLabel(g.kind)} (${g.qualifier.en})`,
        `${g.full_ja}（${g.qualifier.ja}）`,
        `${g.full_ja}(${g.qualifier.ja})`
      );
    }
  }

  return rows;
}

const indexCache = new WeakMap();

function prepareAliases(list, skipDigits = false) {
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    if (!raw) continue;
    if (skipDigits && /^\d+$/.test(raw)) continue;
    const folded = foldText(raw);
    if (!folded) continue;
    const key = `${folded}\0${raw.length}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      raw,
      folded,
      len: raw.length,
      isNonAscii: /[^\x00-\x7f]/.test(folded),
    });
  }
  out.sort((a, b) => b.len - a.len);
  return out;
}

function isAsciiAlnum(code) {
  return (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
}

function matchesFoldedAlias(aliasObj, foldedStr) {
  const f = aliasObj.folded;
  if (aliasObj.isNonAscii) {
    return f.length === 1 ? foldedStr === f : foldedStr.includes(f);
  }
  const flen = f.length;
  let pos = foldedStr.indexOf(f);
  while (pos >= 0) {
    const before = pos > 0 ? foldedStr.charCodeAt(pos - 1) : 0;
    const after = pos + flen < foldedStr.length ? foldedStr.charCodeAt(pos + flen) : 0;
    if (!isAsciiAlnum(before) && !isAsciiAlnum(after)) {
      return true;
    }
    pos = foldedStr.indexOf(f, pos + 1);
  }
  return false;
}

function getGeographyIndex(geography) {
  let index = indexCache.get(geography);
  if (index) return index;

  const byAlias = new Map();
  const prefectures = new Map();
  const codes = new Map();
  const wards = [];
  const wardsByPref = new Map();
  const wardsByCity = new Map();
  const prefList = [];
  const prefEntries = [];
  const muniEntries = [];
  const munisByPref = new Map();
  const muniEntryByCode = new Map();

  for (const g of geography) {
    codes.set(g.location_code || g.municipality_code, g);
    if (!g.municipality_code) {
      prefList.push(g);
      prefEntries.push({
        g,
        // 東京 is the one short name that is safe inside longer text ("東京都内", "東京および近郊").
        aliases: prepareAliases([g.city, ...(g.aliases || []), ...(g.short_ja === '東京' ? [g.short_ja] : [])], true),
      });
    } else {
      const aliases = prepareAliases([g.city, ...(g.aliases || [])]);
      const nonDigitAliases = aliases.filter((a) => !/^\d+$/.test(a.raw));
      const wardList = (g.wards || []).map((w) => ({
        g,
        w,
        aliases: prepareAliases(getWardAliases(w)),
      }));
      const entry = { g, aliases, nonDigitAliases, wards: wardList };
      muniEntries.push(entry);
      muniEntryByCode.set(g.municipality_code, entry);
      let prefMunis = munisByPref.get(g.prefecture);
      if (!prefMunis) {
        prefMunis = [];
        munisByPref.set(g.prefecture, prefMunis);
      }
      prefMunis.push(entry);
      if (wardList.length) {
        wardsByCity.set(g.municipality_code, wardList);
        let prefWards = wardsByPref.get(g.prefecture);
        if (!prefWards) {
          prefWards = [];
          wardsByPref.set(g.prefecture, prefWards);
        }
        for (const wEntry of wardList) {
          wards.push(wEntry);
          prefWards.push(wEntry);
        }
      }
    }

    const keys = new Set([g.city, ...(g.aliases || []), g.short_ja].map(foldText));
    for (const k of keys) {
      if (!k) continue;
      let list = byAlias.get(k);
      if (!list) {
        list = [];
        byAlias.set(k, list);
      }
      list.push(g);
      if (!g.municipality_code) {
        prefectures.set(k, g);
      }
    }

    for (const w of g.wards || []) {
      codes.set(w.code, {
        ...g,
        ward: w.en,
        ward_code: w.code,
        location_code: w.code,
      });
    }
  }

  index = {
    byAlias,
    prefectures,
    codes,
    wards,
    wardsByPref,
    wardsByCity,
    prefList,
    prefEntries,
    muniEntries,
    munisByPref,
    muniEntryByCode,
  };
  indexCache.set(geography, index);
  return index;
}

function getWardAliases(ward) {
  return [ward.code, ward.en, ward.ja, ward.full_ja, ...(ward.aliases || [])].filter(Boolean);
}

function withWard(g, ward) {
  return {
    ...g,
    ward: ward?.en || null,
    ward_code: ward?.code || null,
    location_code: ward?.code || g.location_code,
  };
}

function compareBySize(a, b) {
  return (
    (b.city_rank || 0) - (a.city_rank || 0) ||
    (b.population_2020 || 0) - (a.population_2020 || 0) ||
    a.municipality_code.localeCompare(b.municipality_code)
  );
}

export function locationByCode(code, geography) {
  if (!code) return null;
  return getGeographyIndex(geography).codes.get(String(code)) || null;
}

// Station table (web/data/stations.json): name -> [[ward or municipality code, lines], ...], most lines first.
// Attached only for user imports, so the demo and the first page load never fetch it.
const stationTables = new WeakMap();
export function attachStations(geography, table) {
  if (!stationTables.has(geography) && table?.stations) stationTables.set(geography, new Map(Object.entries(table.stations)));
  return geography;
}

// "新宿駅", "「新富町」駅", "JR新宿駅南口": the run of text before 駅, cut at punctuation.
const STATION_MARK = /([^\s、。・,.\/「」『』()\[\]{}<>:|~※★☆◆◇■□◎○●*＊…-]{1,16}?)[」』]?駅/g;

// Station names in one segment: the segment itself ("新宿", "新宿駅"), or any run marked by 駅,
// using the longest ending of the run that is a station ("JR新宿" -> 新宿). Marked names are blanked
// out of the text (same length, so positions hold) so that a town named like a station
// (新富町 in Miyazaki for 新富町駅 in Tokyo) is not matched instead.
function findStations(segment, stations) {
  if (!stations) return { text: segment, names: [] };
  const names = [];
  const alone = segment.replace(/^[「『]|[」』]$/g, '').replace(/(?:[」』]?駅|\s+station)$/i, '').replace(/^[「『]|[」』]$/g, '');
  if (stations.has(alone)) names.push(alone);
  const text = segment.replace(STATION_MARK, (whole, run) => {
    for (let start = 0; start < run.length; start++) {
      const name = run.slice(start);
      if ((name.length >= 2 || start === 0) && stations.has(name)) {
        names.push(name);
        return run.slice(0, start) + '〓'.repeat(whole.length - start);
      }
    }
    return whole;
  });
  return { text, names: [...new Set(names)] };
}

// The place for a station name: inside the prefecture named in the text if there is one; the area
// with clearly the most lines (at least twice the next); else the city when all share one;
// else ambiguous, for the review.
function stationPlace(names, stations, pref, geography) {
  for (const name of names) {
    const places = (stations.get(name) || []).filter(([code]) => !pref || code.startsWith(pref.prefecture_code));
    const found = places.map(([code, lines]) => ({ g: locationByCode(code, geography), lines })).filter((x) => x.g);
    if (!found.length) continue;
    if (found.length === 1 || found[0].lines >= 2 * found[1].lines) return { ...found[0].g, via_station: true };
    const cities = new Set(found.map((x) => x.g.municipality_code));
    if (cities.size === 1) return { ...locationByCode([...cities][0], geography), via_station: true };
    return { ...(pref || {}), location_code: pref?.location_code || null, unmapped: true, warning: 'ambiguous-ward' };
  }
  return null;
}

/**
 * Parse a free-text Japanese or English location string into a geographic record.
 */
export function parseLocation(value, geography, { prefecture, ward, city: cityContext } = {}) {
  // Lines that only say "Japan" or "全国" are dropped.
  const lines = String(value || '')
    .normalize('NFKC')
    .split(/\s*\n\s*/)
    .filter((line) => line && !isUnknownLocation(line));
  // Several addresses on separate lines: a first line that is a whole address (a city, or a ward
  // of a city that has wards) wins. Otherwise the lines are read together ("Japan⏎Tokyo⏎Toshima"
  // is one place written in steps).
  if (lines.length > 1) {
    const first = parseLocation(lines[0], geography, { prefecture, ward, city: cityContext });
    // A station is only the nearest stop, so a line placed by a station does not win over an address below it.
    if (first?.municipality_code && !first.warning && !first.best_guess && !first.via_station && (first.ward_code || !first.wards?.length)) {
      return first;
    }
  }
  const text = lines.join('\n');
  const stations = stationTables.get(geography);
  const { text: firstSegment, names: stationNames } = findStations(
    text.split(/\s+又は\s+|\s*\/\s*|\s*;\s*/)[0].trim(),
    stations
  );

  const index = getGeographyIndex(geography);
  const foldedFirst = foldText(firstSegment);
  const exact = index.byAlias.get(foldedFirst) || [];
  let matchText = firstSegment;

  // Detect embedded prefecture evidence (e.g. "東京都港区", "Minato-ku, Tokyo").
  const mentions = [];
  if (foldedFirst && !exact.some((e) => e.municipality_code)) {
    const s = foldedFirst;
    for (const { g, aliases } of index.prefEntries) {
      for (const a of aliases) {
        const f = a.folded;
        const flen = f.length;
        let pos = s.indexOf(f);
        while (pos >= 0) {
          let validBoundary = true;
          if (!a.isNonAscii) {
            const before = pos > 0 ? s.charCodeAt(pos - 1) : 0;
            const afterChar = pos + flen < s.length ? s.charCodeAt(pos + flen) : 0;
            validBoundary =
              !(before >= 97 && before <= 122) &&
              !(afterChar >= 97 && afterChar <= 122) &&
              !/^[- ](?:shi|city|ku|ward|cho|machi|town|mura|son|village)\b/.test(s.slice(pos + flen));
          }
          if (validBoundary) {
            mentions.push({ g, pos, alias: a.raw, isNonAscii: a.isNonAscii });
          }
          pos = s.indexOf(f, pos + 1);
        }
      }
    }
  }

  const rankMention = (m) => {
    if (m.isNonAscii || /^\s+prefecture\b/i.test(firstSegment.slice(m.pos + m.alias.length))) {
      return 2;
    }
    return firstSegment.slice(0, m.pos).includes(',') ? 1 : 0;
  };

  if (mentions.length > 1) {
    mentions.sort(
      (a, b) =>
        rankMention(b) - rankMention(a) ||
        (rankMention(a) === 1 ? b.pos - a.pos : a.pos - b.pos) ||
        b.alias.length - a.alias.length
    );
  }

  const mention = mentions[0];
  const pref = mention?.g || (prefecture ? index.prefectures.get(foldText(prefecture)) : undefined);
  if (mention) {
    matchText = firstSegment.slice(0, mention.pos) + ' ' + firstSegment.slice(mention.pos + mention.alias.length);
  }
  const foldedMatch = mention ? foldText(matchText) : foldedFirst;

  // Match candidate municipalities within prefecture context using pre-folded aliases.
  const pool = [];
  if (foldedMatch) {
    const candidates = pref ? index.munisByPref.get(pref.prefecture) || [] : index.muniEntries;
    for (const entry of candidates) {
      for (const a of entry.aliases) {
        if (matchesFoldedAlias(a, foldedMatch)) {
          pool.push({ g: entry.g, entry, length: a.len });
          break;
        }
      }
    }
    if (pool.length > 1) {
      pool.sort((a, b) => b.length - a.length || compareBySize(a.g, b.g));
    }
  }

  const exactCities = exact.filter(
    (g) => g.municipality_code && g.wards?.length && (!pref || g.prefecture === pref.prefecture)
  );
  // Prefer a designated city with wards when a city name ties with a smaller town (e.g. Yokohama City vs Yokohama Town).
  const topTiedWithWards = pool.filter((c) => c.length === pool[0]?.length && c.g.wards?.length);
  const namedCity = topTiedWithWards.length === 1 ? topTiedWithWards[0].g : null;

  const contextCity =
    namedCity ||
    (exactCities.length === 1 ? exactCities[0] : null) ||
    (cityContext
      ? (index.byAlias.get(foldText(cityContext)) || [])
          .filter((g) => g.municipality_code && (!pref || g.prefecture === pref.prefecture))
          .sort(compareBySize)[0] || null
      : null);

  const exactPref = index.prefectures.get(foldedFirst);
  if (exactPref && !exact.some((g) => g.municipality_code) && isUnknownLocation(ward) && !contextCity) {
    return exactPref;
  }

  const wardText = ward || (/(?:-ku|\s+ku|区)$/i.test(firstSegment) ? firstSegment : null);
  const foldedWard = ward ? foldText(ward) : null;
  const wardScope = contextCity
    ? index.wardsByCity.get(contextCity.municipality_code) || []
    : pref
      ? index.wardsByPref.get(pref.prefecture) || []
      : index.wards;
  const wardMatches = [];
  for (const wEntry of wardScope) {
    if (foldedWard) {
      if (wEntry.aliases.some((a) => a.folded === foldedWard)) wardMatches.push(wEntry);
    } else if (foldedMatch && wEntry.aliases.some((a) => matchesFoldedAlias(a, foldedMatch))) {
      wardMatches.push(wEntry);
    }
  }

  // When a parent city context matches a unique ward explicitly written as a ward
  // (e.g. "Chuo-ku" with city: "Sapporo"), resolve it before unrelated municipalities
  // that share the same stem (e.g. Chuo City, Yamanashi).
  if (contextCity && wardText && wardMatches.length === 1) {
    return withWard(wardMatches[0].g, wardMatches[0].w);
  }

  // Guard against resolving an ambiguous bare ward (like "Chuo-ku") as a settlement.
  if ((wardText || (!exact.some((g) => g.municipality_code) && wardMatches.length)) && !contextCity) {
    if (wardMatches.length === 1) {
      return withWard(wardMatches[0].g, wardMatches[0].w);
    }
    if (wardMatches.length > 1 || wardText) {
      return {
        ...(pref || {}),
        location_code: pref?.location_code || null,
        unmapped: true,
        warning: 'ambiguous-ward',
      };
    }
  }

  const matchedMunicipality = pool[0]?.g || (!firstSegment && contextCity ? contextCity : null);
  if (matchedMunicipality) {
    const muniEntry = pool[0]?.entry || index.muniEntryByCode.get(matchedMunicipality.municipality_code);
    // Strip the matched city name before looking for a ward inside free text, so
    // "Sakai, Osaka" does not falsely infer Sakai Ward from the city name itself.
    let foldedWardSearch = foldedMatch;
    if (!ward && muniEntry?.wards.length) {
      const matchedCityAlias = muniEntry.nonDigitAliases.find((a) => matchesFoldedAlias(a, foldedMatch));
      if (matchedCityAlias) {
        const escaped = matchedCityAlias.raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = matchedCityAlias.isNonAscii
          ? new RegExp(escaped, 'i')
          : new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
        foldedWardSearch = foldText(matchText.replace(pattern, ' '));
      }
    }

    let matchedWard = null;
    if (muniEntry?.wards.length) {
      let bestWardLen = -1;
      for (const wEntry of muniEntry.wards) {
        if (foldedWard) {
          if (wEntry.aliases.some((a) => a.folded === foldedWard)) {
            matchedWard = wEntry.w;
            break;
          }
        } else if (foldedWardSearch) {
          const hit = wEntry.aliases.find((a) => matchesFoldedAlias(a, foldedWardSearch));
          if (hit && hit.len > bestWardLen) {
            bestWardLen = hit.len;
            matchedWard = wEntry.w;
          }
        }
      }
    }

    const tied = pool.filter((c) => c.length === pool[0]?.length);
    const hasUnknownWard = !isUnknownLocation(ward) && !matchedWard;
    return {
      ...withWard(matchedMunicipality, matchedWard),
      best_guess: tied.length > 1,
      unmapped: hasUnknownWard,
      warning: hasUnknownWard ? 'unknown-ward' : null,
    };
  }

  if (contextCity && wardMatches.length === 1) {
    return withWard(wardMatches[0].g, wardMatches[0].w);
  }

  // No city or ward named: a station can still place it ("新宿", "「新富町」駅").
  const viaStation = stationNames.length ? stationPlace(stationNames, stations, pref, geography) : null;
  if (viaStation) return viaStation;

  if (!firstSegment) return pref || null;
  // A prefecture named with no city we know ("東京都内", "東京都, 神奈川県, …") is placed at prefecture level.
  if (!exact.some((g) => g.municipality_code)) return exactPref || mention?.g || null;
  return null;
}

export function resolveLocation(city, ward, prefecture, geography) {
  return parseLocation(city, geography, { prefecture, ward });
}

export function resolvePostingLocations(row, geography) {
  const posting = { ...row };
  const errors = [];
  const warnings = [];
  let bestGuess = false;

  if (!isUnknownLocation(row.location_code)) {
    const g = locationByCode(row.location_code, geography);
    if (!g) {
      return { posting, errors: [`Invalid location_code: ${row.location_code}`], warnings, bestGuess };
    }
    for (const prefix of ['actual', 'assumed']) {
      const key = `location_${prefix}_code`;
      const part = Object.hasOwn(row, key)
        ? isUnknownLocation(row[key])
          ? null
          : locationByCode(row[key], geography)
        : g;
      if (!isUnknownLocation(row[key]) && !part) {
        errors.push(`Invalid ${key}: ${row[key]}`);
      }
      posting[key] = part?.location_code || null;
      posting[`location_${prefix}_city`] = part?.municipality_code ? part.city : null;
      posting[`location_${prefix}_ward`] = part?.ward || null;
    }
    posting.location_code = g.location_code;
    posting.prefecture = g.prefecture;
    posting.region = g.region;
    posting.metro_area = g.metro_area;
    return { posting, errors, warnings, bestGuess };
  }

  if (!isUnknownLocation(row.prefecture) && !getGeographyIndex(geography).prefectures.has(foldText(row.prefecture))) {
    errors.push(`Unknown prefecture: ${row.prefecture}`);
  }

  const texts = {
    actual: row.location_actual_city || row.location,
    assumed: row.location_assumed_city || row.location_assumed || row.location || row.location_actual_city,
  };
  const results = {};
  const bareParseCache = new Map();
  const parseBare = (text) => {
    if (isUnknownLocation(text)) return null;
    if (!bareParseCache.has(text)) {
      bareParseCache.set(text, parseLocation(text, geography));
    }
    return bareParseCache.get(text);
  };

  for (const prefix of ['actual', 'assumed']) {
    const value = texts[prefix];
    const other = texts[prefix === 'actual' ? 'assumed' : 'actual'];
    const otherMatch = parseBare(other);
    const counterpart = otherMatch && !otherMatch.best_guess && !otherMatch.unmapped ? otherMatch : null;

    const context = {
      prefecture: row.prefecture || counterpart?.prefecture,
      city: counterpart?.city,
      ward: row[`location_${prefix}_ward`],
    };

    let g = isUnknownLocation(value)
      ? prefix === 'assumed'
        ? parseLocation('', geography, context)
        : null
      : value === other && !row.prefecture && !context.ward && counterpart
        ? counterpart
        : parseLocation(value, geography, context);

    // An explicit stated city may differ from an assumed headquarters.
    if (!g && prefix === 'actual' && !isUnknownLocation(value)) {
      g = parseLocation(value, geography, { ward: context.ward });
    }

    if (g?.warning === 'ambiguous-ward') {
      warnings.push({ field: `location_${prefix}`, value: context.ward || value, reason: g.warning });
      if (!g.location_code) g = null;
    } else if (g?.warning === 'unknown-ward') {
      errors.push(`Unknown ${g.city} ward: ${context.ward}`);
    }

    if (!g && !isUnknownLocation(value) && !warnings.some((w) => w.field === `location_${prefix}`)) {
      errors.push(`Unknown ${prefix === 'actual' ? 'actual city' : 'city'}: ${value}`);
    }
    if (g?.best_guess) bestGuess = true;

    results[prefix] = g;
    posting[`location_${prefix}_code`] = g?.location_code || null;
    posting[`location_${prefix}_city`] = g ? (g.municipality_code ? g.city : null) : null;
    posting[`location_${prefix}_ward`] = g?.ward || null;
  }

  if (
    row.location &&
    results.actual?.ward_code &&
    results.actual.municipality_code === results.assumed?.municipality_code &&
    !results.assumed.ward_code
  ) {
    results.assumed = results.actual;
    posting.location_assumed_code = results.actual.location_code;
    posting.location_assumed_ward = results.actual.ward;
  }

  const primary = results.assumed || results.actual;
  const finest =
    results.actual?.ward_code && results.actual.municipality_code === primary?.municipality_code
      ? results.actual
      : primary;

  posting.location_code = finest?.location_code || null;
  posting.prefecture = primary?.prefecture || row.prefecture || null;
  posting.region = primary?.region || null;
  posting.metro_area = primary?.metro_area || null;

  const uniqueWarnings = warnings.filter(
    (w, i) => warnings.findIndex((v) => v.value === w.value && v.reason === w.reason) === i
  );
  return { posting, errors: [...new Set(errors)], warnings: uniqueWarnings, bestGuess, viaStation: Boolean(primary?.via_station) };
}

export function locate(posting, mode, geography) {
  const isStated = mode === 'stated';
  const codeKey = isStated ? 'location_actual_code' : 'location_assumed_code';

  if (Object.hasOwn(posting, codeKey)) {
    return locationByCode(posting[codeKey], geography);
  }
  if (posting.location_code) {
    return locationByCode(posting.location_code, geography);
  }

  const city = posting[isStated ? 'location_actual_city' : 'location_assumed_city'];
  const ward = posting[isStated ? 'location_actual_ward' : 'location_assumed_ward'];
  if (isStated && isUnknownLocation(city)) return null;

  const other = posting[isStated ? 'location_assumed_city' : 'location_actual_city'];
  const context = !isUnknownLocation(other) ? parseLocation(other, geography) : null;
  const g =
    !isStated && isUnknownLocation(city)
      ? resolveLocation(null, ward, posting.prefecture, geography)
      : resolveLocation(city, ward, posting.prefecture || context?.prefecture, geography) ||
        (isStated ? resolveLocation(city, ward, null, geography) : null);

  return g?.location_code ? g : null;
}

export function municipalityName(g, lang, typed = false) {
  if (lang === 'ja') {
    return g.full_ja + (g.qualifyJa ? `（${g.qualifier.ja}）` : '');
  }
  if (lang === 'ru') {
    const name = localName({ code: g.municipality_code, en: g.city }, lang);
    return (
      (typed ? `${RU_KIND[g.kind] || RU_KIND.city} ` : '') +
      name +
      (g.qualifier ? ` (округ ${localName({ en: g.qualifier.en }, lang)})` : '')
    );
  }
  return g.city + (typed ? ` ${kindLabel(g.kind)}` : '') + (g.qualifier ? ` (${g.qualifier.en})` : '');
}

export function cityHasPrefectureName(city, names) {
  return names.cities.some((c) => c.en === city) && names.prefectures.some((p) => p.en === city);
}

export function displayCityName(city, lang, names) {
  const c = names.cities.find((item) => item.en === city);
  if (lang === 'ja') {
    return c?.code === '13100' ? '東京23区' : c?.ja || city;
  }
  if (lang === 'ru') {
    if (c?.code === '13100') return 'Токио (23 района)';
    return (cityHasPrefectureName(city, names) ? 'Город ' : '') + localName(c || { en: city }, lang);
  }
  return city + (cityHasPrefectureName(city, names) ? ' City' : '');
}

export function quickAreaNames(view, geography, names) {
  const totalsBy = (key) => {
    const out = {};
    for (const g of geography) {
      if (g.municipality_code) {
        out[g[key]] = (out[g[key]] || 0) + g.population_2020;
      }
    }
    return out;
  };

  const regions = totalsBy('region');
  const prefs = totalsBy('prefecture');
  const metros = totalsBy('metro_area');
  const byDescending = (totals) => (a, b) => (totals[b.en] || 0) - (totals[a.en] || 0) || a.en.localeCompare(b.en);

  if (view === 'region') {
    return names.regions.slice().sort(byDescending(regions)).map((n) => n.en);
  }
  if (view === 'metro_area') {
    return names.metros.slice().sort(byDescending(metros)).map((n) => n.en);
  }

  const corePrefCodes = new Set(names.cities.map((c) => c.code.slice(0, 2)));
  return names.prefectures
    .filter((p) => corePrefCodes.has(p.code))
    .sort((a, b) => (regions[b.region] || 0) - (regions[a.region] || 0) || byDescending(prefs)(a, b))
    .map((p) => p.en);
}

export function placeTitle(selection, lang, names, geography) {
  const { view, name, code, remainder = false } = selection;
  const ja = lang === 'ja';
  const ru = lang === 'ru';
  const rest = (title) => (ja ? `${title}（その他）` : ru ? `${title} (остальная часть)` : `Rest of ${title}`);
  const formatPref = (p) => {
    if (ja) return p.ja;
    const bare = p.en === 'Tokyo' || p.en === 'Hokkaido';
    if (ru) return bare ? localName(p, lang) : `Префектура ${localName(p, lang)}`;
    return bare ? p.en : `${p.en} Prefecture`;
  };
  const regionName = (r) => localName(names.regions.find((n) => n.en === r) || { en: r, ja: r }, lang) || r;

  if (view === 'subprefecture') {
    const sub = geography.find((g) => g.subprefecture?.code === code)?.subprefecture;
    const title = ja
      ? sub?.ja || name
      : ru
        ? `Округ ${localName({ en: sub?.en || name }, lang)}`
        : `${sub?.en || name} Subprefecture`;
    return {
      line1: remainder ? rest(title) : title,
      line2: ja ? '北海道' : ru ? 'Хоккайдо' : 'Hokkaido',
    };
  }

  const parent = locationByCode(code, geography);
  if (view === 'city' || view === 'municipality' || view === 'ward') {
    const pref = names.prefectures.find((p) => p.code === parent?.prefecture_code);
    if (!parent || !pref) return { line1: name, line2: '' };

    const ward = view === 'ward' ? parent.wards.find((w) => w.code === code) : null;
    const isTokyoSpecial = parent.municipality_code === '13100';
    let line1;
    if (ward) {
      if (ja) line1 = ward.ja;
      else if (ru) line1 = `${isTokyoSpecial ? 'Специальный район' : 'Район'} ${localName(ward, lang)}`;
      else line1 = `${ward.en}${isTokyoSpecial ? ' City' : ' Ward'}`;
    } else if (isTokyoSpecial) {
      line1 = ja ? '東京23区' : ru ? 'Токио (23 специальных района)' : 'Tokyo City (23 wards)';
    } else {
      line1 = municipalityName(parent, lang, true);
    }

    let parentCity = '';
    if (ward && !isTokyoSpecial) {
      if (ja) parentCity = parent.full_ja;
      else if (ru) parentCity = `город ${localName({ code: parent.municipality_code, en: parent.city }, lang)}`;
      else parentCity = `${parent.city} City`;
    }
    return {
      line1,
      parentCity,
      line2: formatPref(pref),
      oneLine: parentCity ? (ja ? parentCity + line1 : `${line1}, ${parentCity}`) : line1,
    };
  }

  if (view === 'region') {
    return { line1: ja ? `${regionName(name)}地方` : ru ? `Регион ${regionName(name)}` : `${name} Region`, line2: '' };
  }

  const metro = names.metros.find((m) => m.en === name);
  if (view === 'metro_area' && metro) {
    const totals = new Map();
    for (const g of geography) {
      if (g.municipality_code && g.metro_area === name) {
        totals.set(g.prefecture, (totals.get(g.prefecture) || 0) + g.population_2020);
      }
    }
    const memberPrefs = [...totals]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([en]) => names.prefectures.find((p) => p.en === en))
      .filter(Boolean);

    const title = ja ? (metro.id === 'greater-tokyo' ? '首都圏' : metro.ja) : localName(metro, lang);
    return {
      line1: remainder ? rest(title) : title,
      line2:
        (ja ? '大都市圏 · ' : ru ? 'Агломерация · ' : 'Metro area · ') +
        memberPrefs.map((p) => localName(p, lang)).join(ja ? '、' : ', '),
    };
  }

  const pref = names.prefectures.find((p) =>
    code || selection.prefecture ? p.code === (code || selection.prefecture) : p.en === name
  );
  if (pref) {
    const title = formatPref(pref);
    const hokkaido = pref.en === 'Hokkaido';
    return {
      line1: remainder ? rest(title) : title,
      line2: ja
        ? regionName(pref.region) + (hokkaido ? '地方' : '')
        : ru
          ? `Регион ${regionName(pref.region)}`
          : pref.region + (hokkaido ? ' region' : ''),
    };
  }

  return { line1: name, line2: '' };
}

/**
 * Propagate split thresholds through hand-picked fill municipalities.
 */
export function fillSplitThresholds(items, thresholds) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of items) {
      if (!item.fill) continue;
      const neighborMin = Math.min(
        thresholds.get(item.code),
        ...(item.split_neighbors || []).map((code) => thresholds.get(code) ?? Infinity)
      );
      if (neighborMin < thresholds.get(item.code)) {
        thresholds.set(item.code, neighborMin);
        changed = true;
      }
    }
  }
  return thresholds;
}

/**
 * Assign enclosed micro-slivers to their longest bordering split neighbour
 * for visual painting only (never changes statistical count ownership).
 */
export function displaySliverOwners(slivers, municipalities, cities, coreCities) {
  const wardToCity = new Map(coreCities.flatMap((c) => c.ward_codes.map((code) => [code, c.code])));
  const resolveSplitOwner = (code) => {
    if (municipalities.has(code)) return code;
    const city = wardToCity.get(code);
    if (city && cities.has(city)) {
      return cities.wards?.has(city) ? code : city;
    }
    return null;
  };

  const owners = new Map();
  const claimedParts = new Set();
  const ordered = [...slivers].sort(
    (a, b) => b.properties.source_parts.length - a.properties.source_parts.length
  );

  for (const geom of ordered) {
    const props = geom.properties;
    if (props.source_parts.some((idx) => claimedParts.has(idx))) continue;
    if (props.source_codes.some(resolveSplitOwner)) continue;

    const borders = new Map();
    let splitKm = 0;
    for (const [code, km] of props.neighbors) {
      const target = resolveSplitOwner(code);
      if (target) {
        splitKm += km;
        borders.set(target, (borders.get(target) || 0) + km);
      }
    }

    if (splitKm + 1e-9 < 0.95 * props.land_border_km) continue;
    const winner = [...borders].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
    if (winner) {
      owners.set(geom.id, winner);
      for (const idx of props.source_parts) claimedParts.add(idx);
    }
  }

  return owners;
}
