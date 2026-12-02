export type PlaceSuggestion = {
  id: string;
  name: string;
  area: string;
  city: string;
  postcode?: string;
  lat: number;
  lng: number;
};

export const UK_PLACES: PlaceSuggestion[] = [
  // London Boroughs & Neighbourhoods
  { id: 'uk-lon-kensington', name: 'Kensington & Chelsea', area: 'High Street Kensington & South Kensington', city: 'London', postcode: 'W8', lat: 51.5014, lng: -0.1919 },
  { id: 'uk-lon-canary', name: 'Canary Wharf', area: 'One Canada Square & Isle of Dogs', city: 'London', postcode: 'E14', lat: 51.5054, lng: -0.0209 },
  { id: 'uk-lon-soho', name: 'Soho & West End', area: 'Oxford Street, Regent Street & Piccadilly', city: 'London', postcode: 'W1F', lat: 51.5136, lng: -0.1365 },
  { id: 'uk-lon-shoreditch', name: 'Shoreditch & Hackney', area: 'Old Street, Brick Lane & Dalston', city: 'London', postcode: 'E1', lat: 51.5246, lng: -0.0780 },
  { id: 'uk-lon-camden', name: 'Camden Town', area: 'Camden High Street & Chalk Farm', city: 'London', postcode: 'NW1', lat: 51.5390, lng: -0.1426 },
  { id: 'uk-lon-greenwich', name: 'Greenwich', area: 'Cutty Sark, Greenwich Park & Peninsula', city: 'London', postcode: 'SE10', lat: 51.4826, lng: -0.0077 },
  { id: 'uk-lon-brixton', name: 'Brixton & Lambeth', area: 'Brixton Hill & Electric Avenue', city: 'London', postcode: 'SW9', lat: 51.4613, lng: -0.1156 },
  { id: 'uk-lon-hammersmith', name: 'Hammersmith & Fulham', area: 'King Street & Brook Green', city: 'London', postcode: 'W6', lat: 51.4927, lng: -0.2239 },
  { id: 'uk-lon-nottinghill', name: 'Notting Hill', area: 'Portobello Road & Ladbroke Grove', city: 'London', postcode: 'W11', lat: 51.5117, lng: -0.2054 },
  { id: 'uk-lon-westminster', name: 'Westminster & Victoria', area: 'Parliament Square & Pimlico', city: 'London', postcode: 'SW1A', lat: 51.4975, lng: -0.1357 },
  { id: 'uk-lon-wimbledon', name: 'Wimbledon', area: 'Wimbledon Village & Broadway', city: 'London', postcode: 'SW19', lat: 51.4214, lng: -0.2064 },
  { id: 'uk-lon-stratford', name: 'Stratford', area: 'Queen Elizabeth Olympic Park & Newham', city: 'London', postcode: 'E20', lat: 51.5416, lng: -0.0033 },
  { id: 'uk-lon-clapham', name: 'Clapham & Battersea', area: 'Clapham Common & Northcote Road', city: 'London', postcode: 'SW4', lat: 51.4618, lng: -0.1384 },
  { id: 'uk-lon-islington', name: 'Islington & Angel', area: 'Upper Street & Highbury', city: 'London', postcode: 'N1', lat: 51.5362, lng: -0.1033 },
  { id: 'uk-lon-richmond', name: 'Richmond upon Thames', area: 'Richmond Green & Kew', city: 'London', postcode: 'TW9', lat: 51.4613, lng: -0.3037 },
  { id: 'uk-lon-croydon', name: 'Croydon', area: 'East Croydon & Surrey Street', city: 'London', postcode: 'CR0', lat: 51.3762, lng: -0.0982 },
  { id: 'uk-lon-ealing', name: 'Ealing Broadway', area: 'Ealing Common & Acton', city: 'London', postcode: 'W5', lat: 51.5130, lng: -0.3089 },
  { id: 'uk-lon-paddington', name: 'Paddington & Marylebone', area: 'Praed Street & Baker Street', city: 'London', postcode: 'W2', lat: 51.5154, lng: -0.1755 },
  { id: 'uk-lon-kingscross', name: "King's Cross & Bloomsbury", area: 'Granary Square & Russell Square', city: 'London', postcode: 'N1C', lat: 51.5308, lng: -0.1238 },
  { id: 'uk-lon-wembley', name: 'Wembley', area: 'Wembley Park & High Road', city: 'London', postcode: 'HA9', lat: 51.5523, lng: -0.2966 },

  // Manchester & North West
  { id: 'uk-man-nq', name: 'Northern Quarter', area: 'Stevenson Square & Piccadilly', city: 'Manchester', postcode: 'M1', lat: 53.4839, lng: -2.2339 },
  { id: 'uk-man-deansgate', name: 'Deansgate & Spinningfields', area: 'Manchester City Centre', city: 'Manchester', postcode: 'M3', lat: 53.4794, lng: -2.2512 },
  { id: 'uk-man-didsbury', name: 'Didsbury', area: 'Wilmslow Road & West Didsbury', city: 'Manchester', postcode: 'M20', lat: 53.4170, lng: -2.2314 },
  { id: 'uk-man-salford', name: 'Salford Quays & MediaCity', area: 'The Quays, Greater Manchester', city: 'Salford', postcode: 'M50', lat: 53.4722, lng: -2.2974 },
  { id: 'uk-liv-albert', name: 'Albert Dock & City Centre', area: 'Liverpool Waterfront & Bold Street', city: 'Liverpool', postcode: 'L3', lat: 53.4005, lng: -2.9916 },
  { id: 'uk-liv-baltic', name: 'Baltic Triangle', area: 'Jamaica Street & Ropewalks', city: 'Liverpool', postcode: 'L1', lat: 53.3976, lng: -2.9792 },
  { id: 'uk-chester', name: 'Chester City Centre', area: 'Eastgate Street & The Rows', city: 'Chester', postcode: 'CH1', lat: 53.1905, lng: -2.8919 },
  { id: 'uk-preston', name: 'Preston City Centre', area: 'Fishergate & Winckley Square', city: 'Preston', postcode: 'PR1', lat: 53.7632, lng: -2.7031 },
  { id: 'uk-blackpool', name: 'Blackpool Promenade', area: 'Town Centre & North Shore', city: 'Blackpool', postcode: 'FY1', lat: 53.8175, lng: -3.0357 },
  { id: 'uk-lancaster', name: 'Lancaster', area: 'Market Square & Castle Hill', city: 'Lancaster', postcode: 'LA1', lat: 54.0466, lng: -2.8007 },

  // Birmingham & Midlands
  { id: 'uk-bham-centre', name: 'Birmingham City Centre', area: 'New Street, Bullring & Colmore Row', city: 'Birmingham', postcode: 'B1', lat: 52.4797, lng: -1.9027 },
  { id: 'uk-bham-edgbaston', name: 'Edgbaston & Harborne', area: 'Five Ways & Botanical Gardens', city: 'Birmingham', postcode: 'B15', lat: 52.4675, lng: -1.9242 },
  { id: 'uk-bham-jq', name: 'Jewellery Quarter', area: 'St Pauls Square & Hockley', city: 'Birmingham', postcode: 'B18', lat: 52.4871, lng: -1.9122 },
  { id: 'uk-solihull', name: 'Solihull', area: 'Touchwood & High Street', city: 'Solihull', postcode: 'B91', lat: 52.4128, lng: -1.7782 },
  { id: 'uk-coventry', name: 'Coventry City Centre', area: 'Cathedral Quarter & Broadgate', city: 'Coventry', postcode: 'CV1', lat: 52.4081, lng: -1.5106 },
  { id: 'uk-wolverhampton', name: 'Wolverhampton', area: 'Queen Square & Chapel Ash', city: 'Wolverhampton', postcode: 'WV1', lat: 52.5862, lng: -2.1288 },
  { id: 'uk-nottingham', name: 'Nottingham & Lace Market', area: 'Old Market Square & Hockley', city: 'Nottingham', postcode: 'NG1', lat: 52.9548, lng: -1.1581 },
  { id: 'uk-leicester', name: 'Leicester City Centre', area: 'Highcross & Cultural Quarter', city: 'Leicester', postcode: 'LE1', lat: 52.6369, lng: -1.1398 },
  { id: 'uk-derby', name: 'Derby Cathedral Quarter', area: 'Iron Gate & Market Place', city: 'Derby', postcode: 'DE1', lat: 52.9225, lng: -1.4746 },
  { id: 'uk-stoke', name: 'Stoke-on-Trent', area: 'Hanley & Cultural Quarter', city: 'Stoke-on-Trent', postcode: 'ST1', lat: 53.0258, lng: -2.1763 },
  { id: 'uk-stratford-avon', name: 'Stratford-upon-Avon', area: 'Henley Street & Riverside', city: 'Stratford-upon-Avon', postcode: 'CV37', lat: 52.1917, lng: -1.7083 },

  // Yorkshire & North East
  { id: 'uk-leeds-centre', name: 'Leeds City Centre', area: 'Briggate, Victoria Quarter & Calls', city: 'Leeds', postcode: 'LS1', lat: 53.7997, lng: -1.5492 },
  { id: 'uk-leeds-headingley', name: 'Headingley', area: 'Otley Road & Hyde Park', city: 'Leeds', postcode: 'LS6', lat: 53.8195, lng: -1.5767 },
  { id: 'uk-sheffield', name: 'Sheffield & Kelham Island', area: 'Division Street & Devonshire Quarter', city: 'Sheffield', postcode: 'S1', lat: 53.3811, lng: -1.4701 },
  { id: 'uk-york', name: 'York Historic Centre', area: 'The Shambles, Minster & Micklegate', city: 'York', postcode: 'YO1', lat: 53.9591, lng: -1.0815 },
  { id: 'uk-harrogate', name: 'Harrogate', area: 'Montpellier Quarter & Valley Gardens', city: 'Harrogate', postcode: 'HG1', lat: 53.9921, lng: -1.5418 },
  { id: 'uk-bradford', name: 'Bradford City Centre', area: 'Little Germany & City Park', city: 'Bradford', postcode: 'BD1', lat: 53.7938, lng: -1.7564 },
  { id: 'uk-hull', name: 'Kingston upon Hull', area: 'Hull Marina & Old Town', city: 'Hull', postcode: 'HU1', lat: 53.7457, lng: -0.3367 },
  { id: 'uk-newcastle', name: 'Newcastle Quayside & Grainger Town', area: 'Grey Street & Jesmond', city: 'Newcastle upon Tyne', postcode: 'NE1', lat: 54.9783, lng: -1.6178 },
  { id: 'uk-durham', name: 'Durham City', area: 'Market Place & Peninsula', city: 'Durham', postcode: 'DH1', lat: 54.7753, lng: -1.5849 },
  { id: 'uk-sunderland', name: 'Sunderland', area: 'Sunniside & Roker Seafront', city: 'Sunderland', postcode: 'SR1', lat: 54.9069, lng: -1.3838 },

  // South West (Bristol, Bath, Exeter, Cornwall, Dorset)
  { id: 'uk-bristol-clifton', name: 'Clifton & Harbourside', area: 'Clifton Village & Park Street', city: 'Bristol', postcode: 'BS8', lat: 51.4545, lng: -2.6130 },
  { id: 'uk-bristol-centre', name: 'Bristol Old City & Stokes Croft', area: 'Corn Street & Broadmead', city: 'Bristol', postcode: 'BS1', lat: 51.4545, lng: -2.5879 },
  { id: 'uk-bath', name: 'Bath City Centre', area: 'Royal Crescent, Milsom Street & Abbey', city: 'Bath', postcode: 'BA1', lat: 51.3811, lng: -2.3590 },
  { id: 'uk-exeter', name: 'Exeter Cathedral Quarter', area: 'High Street & Quayside', city: 'Exeter', postcode: 'EX1', lat: 50.7184, lng: -3.5339 },
  { id: 'uk-plymouth', name: 'Plymouth Barbican & Hoe', area: 'Royal William Yard & City Centre', city: 'Plymouth', postcode: 'PL1', lat: 50.3755, lng: -4.1427 },
  { id: 'uk-bournemouth', name: 'Bournemouth & Westbourne', area: 'Seafront & Square', city: 'Bournemouth', postcode: 'BH1', lat: 50.7192, lng: -1.8808 },
  { id: 'uk-cheltenham', name: 'Cheltenham', area: 'Montpellier & Promenade', city: 'Cheltenham', postcode: 'GL50', lat: 51.8994, lng: -2.0783 },

  // South East & East of England (Oxford, Cambridge, Brighton, Reading, etc.)
  { id: 'uk-oxford', name: 'Oxford City Centre & Jericho', area: 'High Street, Cornmarket & Walton Street', city: 'Oxford', postcode: 'OX1', lat: 51.7520, lng: -1.2577 },
  { id: 'uk-cambridge', name: 'Cambridge City Centre & Mill Road', area: "King's Parade & Market Square", city: 'Cambridge', postcode: 'CB2', lat: 52.2053, lng: 0.1218 },
  { id: 'uk-brighton', name: 'Brighton & The Lanes', area: 'North Laine & Hove Seafront', city: 'Brighton', postcode: 'BN1', lat: 50.8225, lng: -0.1372 },
  { id: 'uk-reading', name: 'Reading Town Centre', area: 'Forbury Gardens & Oracle Riverside', city: 'Reading', postcode: 'RG1', lat: 51.4543, lng: -0.9781 },
  { id: 'uk-miltonkeynes', name: 'Milton Keynes Central', area: 'Campbell Park & Midsummer Boulevard', city: 'Milton Keynes', postcode: 'MK9', lat: 52.0406, lng: -0.7594 },
  { id: 'uk-guildford', name: 'Guildford', area: 'High Street & Castle Grounds', city: 'Guildford', postcode: 'GU1', lat: 51.2362, lng: -0.5704 },
  { id: 'uk-windsor', name: 'Windsor & Eton', area: 'Castle Hill & Peascod Street', city: 'Windsor', postcode: 'SL4', lat: 51.4839, lng: -0.6044 },
  { id: 'uk-stalbans', name: 'St Albans', area: 'Cathedral Quarter & Market Place', city: 'St Albans', postcode: 'AL1', lat: 51.7527, lng: -0.3394 },
  { id: 'uk-norwich', name: 'Norwich Lanes & Elm Hill', area: 'Gentleman Walk & Cathedral Close', city: 'Norwich', postcode: 'NR2', lat: 52.6309, lng: 1.2974 },
  { id: 'uk-chelmsford', name: 'Chelmsford', area: 'Bond Street & Moulsham Street', city: 'Chelmsford', postcode: 'CM1', lat: 51.7356, lng: 0.4685 },
  { id: 'uk-southampton', name: 'Southampton Ocean Village', area: 'Above Bar & Oxford Street', city: 'Southampton', postcode: 'SO14', lat: 50.9097, lng: -1.4044 },
  { id: 'uk-portsmouth', name: 'Portsmouth & Southsea', area: 'Gunwharf Quays & Albert Road', city: 'Portsmouth', postcode: 'PO1', lat: 50.8198, lng: -1.0880 },
  { id: 'uk-canterbury', name: 'Canterbury', area: 'Cathedral Precincts & Westgate', city: 'Canterbury', postcode: 'CT1', lat: 51.2802, lng: 1.0789 },

  // Scotland
  { id: 'uk-edi-oldtown', name: 'Edinburgh Old Town & New Town', area: 'Royal Mile, Princes Street & George Street', city: 'Edinburgh', postcode: 'EH1', lat: 55.9533, lng: -3.1883 },
  { id: 'uk-edi-leith', name: 'Leith & The Shore', area: 'Leith Walk & Ocean Terminal', city: 'Edinburgh', postcode: 'EH6', lat: 55.9755, lng: -3.1665 },
  { id: 'uk-edi-morningside', name: 'Morningside & Stockbridge', area: 'Bruntsfield & Raeburn Place', city: 'Edinburgh', postcode: 'EH10', lat: 55.9325, lng: -3.2096 },
  { id: 'uk-gla-centre', name: 'Glasgow Merchant City & Centre', area: 'Buchanan Street & George Square', city: 'Glasgow', postcode: 'G1', lat: 55.8642, lng: -4.2518 },
  { id: 'uk-gla-west', name: 'Glasgow West End', area: 'Byres Road, Ashton Lane & Finnieston', city: 'Glasgow', postcode: 'G12', lat: 55.8756, lng: -4.2923 },
  { id: 'uk-aberdeen', name: 'Aberdeen City Centre', area: 'Union Street & Old Aberdeen', city: 'Aberdeen', postcode: 'AB10', lat: 57.1497, lng: -2.0943 },
  { id: 'uk-dundee', name: 'Dundee Waterfront', area: 'Perth Road & City Square', city: 'Dundee', postcode: 'DD1', lat: 56.4620, lng: -2.9707 },
  { id: 'uk-inverness', name: 'Inverness', area: 'High Street & River Ness', city: 'Inverness', postcode: 'IV1', lat: 57.4778, lng: -4.2247 },
  { id: 'uk-stirling', name: 'Stirling', area: 'Old Town & King Street', city: 'Stirling', postcode: 'FK8', lat: 56.1165, lng: -3.9369 },
  { id: 'uk-standrews', name: 'St Andrews', area: 'Market Street & South Street', city: 'St Andrews', postcode: 'KY16', lat: 56.3398, lng: -2.7967 },

  // Wales
  { id: 'uk-cardiff-bay', name: 'Cardiff City Centre & Bay', area: 'Queen Street, St Mary Street & Mermaid Quay', city: 'Cardiff', postcode: 'CF10', lat: 51.4816, lng: -3.1791 },
  { id: 'uk-cardiff-pontcanna', name: 'Pontcanna & Canton', area: 'Cathedral Road & Cowbridge Road', city: 'Cardiff', postcode: 'CF11', lat: 51.4847, lng: -3.2017 },
  { id: 'uk-swansea', name: 'Swansea Marina & Uplands', area: 'Wind Street & Mumbles Road', city: 'Swansea', postcode: 'SA1', lat: 51.6214, lng: -3.9436 },
  { id: 'uk-newport', name: 'Newport', area: 'Commercial Street & Riverfront', city: 'Newport', postcode: 'NP20', lat: 51.5842, lng: -2.9977 },
  { id: 'uk-wrexham', name: 'Wrexham', area: 'High Street & Eagles Meadow', city: 'Wrexham', postcode: 'LL11', lat: 53.0462, lng: -2.9925 },

  // Northern Ireland
  { id: 'uk-belfast-centre', name: 'Belfast Cathedral Quarter & Centre', area: 'Donegall Place & Titanic Quarter', city: 'Belfast', postcode: 'BT1', lat: 54.5973, lng: -5.9301 },
  { id: 'uk-belfast-queens', name: "Belfast Queen's Quarter", area: 'Lisburn Road & Botanic Avenue', city: 'Belfast', postcode: 'BT9', lat: 54.5815, lng: -5.9378 },
  { id: 'uk-derry', name: 'Derry / Londonderry', area: 'Walled City & Peace Bridge', city: 'Derry', postcode: 'BT48', lat: 54.9966, lng: -7.3086 },
  { id: 'uk-lisburn', name: 'Lisburn', area: 'Bow Street & Lagan Valley', city: 'Lisburn', postcode: 'BT28', lat: 54.5162, lng: -6.0580 },
];

export const FEATURED_UK_HOTSPOTS: PlaceSuggestion[] = UK_PLACES.filter((p) =>
  [
    'uk-lon-kensington',
    'uk-lon-canary',
    'uk-lon-soho',
    'uk-lon-shoreditch',
    'uk-man-nq',
    'uk-bham-centre',
    'uk-edi-oldtown',
    'uk-bristol-clifton',
    'uk-gla-centre',
    'uk-liv-albert',
    'uk-leeds-centre',
    'uk-oxford',
    'uk-cambridge',
    'uk-brighton',
    'uk-cardiff-bay',
    'uk-belfast-centre',
  ].includes(p.id)
);

export function filterLocalUKPlaces(query: string): PlaceSuggestion[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return FEATURED_UK_HOTSPOTS;

  const tokens = trimmed.split(/[\s,]+/).filter(Boolean);
  return UK_PLACES.filter((place) => {
    const haystack = `${place.name} ${place.area} ${place.city} ${place.postcode || ''}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export async function searchAllUKPlaces(
  query: string,
  signal?: AbortSignal
): Promise<PlaceSuggestion[]> {
  const localMatches = filterLocalUKPlaces(query);
  const trimmed = query.trim();

  if (trimmed.length < 2) {
    return localMatches;
  }

  try {
    const response = await fetch(
      `/api/places/search?q=${encodeURIComponent(trimmed)}`,
      {
        signal,
        headers: {
          Accept: 'application/json',
        },
      }
    );

    if (!response.ok) {
      return localMatches;
    }

    const json = (await response.json()) as { results?: PlaceSuggestion[] };
    const remotePlaces = Array.isArray(json.results) ? json.results : [];
    if (remotePlaces.length === 0) {
      return localMatches;
    }

    const merged: PlaceSuggestion[] = [...localMatches];
    for (const remote of remotePlaces) {
      if (
        typeof remote.lat !== 'number' ||
        typeof remote.lng !== 'number' ||
        !Number.isFinite(remote.lat) ||
        !Number.isFinite(remote.lng)
      ) {
        continue;
      }
      const isDuplicate = merged.some(
        (existing) =>
          Math.abs(existing.lat - remote.lat) < 0.008 &&
          Math.abs(existing.lng - remote.lng) < 0.008 &&
          existing.name.toLowerCase() === remote.name.toLowerCase()
      );
      if (!isDuplicate) {
        merged.push(remote);
      }
    }

    return merged.slice(0, 16);
  } catch {
    return localMatches;
  }
}

export async function reverseGeocodeUK(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<PlaceSuggestion | null> {
  try {
    const response = await fetch(
      `/api/places/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
      {
        signal,
        headers: {
          Accept: 'application/json',
        },
      }
    );
    if (!response.ok) return null;
    const json = (await response.json()) as { result?: PlaceSuggestion | null };
    return json.result || null;
  } catch {
    return null;
  }
}

