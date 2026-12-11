// ═══ gazetteer.js — the bundled birthplace list (v2.2, Decision 8) ═══
// A few hundred towns and cities with coordinates and IANA timezone, kept
// inside the APK so a birthplace never has to leave the phone to be
// resolved. The stored zone is the place's real IANA zone; the offset the
// chart needs is derived from it on-device at the birth date. A birthplace
// the list doesn't know falls back to manual coordinates in the profile
// room — never to a network call.
// Entries: [name, region, lat, lonEast, ianaZone]
const GAZETTEER = [
  // ── Maine first — this is a Maine house ──
  ["Bucksport","Maine, USA",44.57,-68.79,"America/New_York"],
  ["Bangor","Maine, USA",44.80,-68.77,"America/New_York"],
  ["Brewer","Maine, USA",44.80,-68.73,"America/New_York"],
  ["Portland","Maine, USA",43.66,-70.26,"America/New_York"],
  ["Augusta","Maine, USA",44.31,-69.78,"America/New_York"],
  ["Lewiston","Maine, USA",44.10,-70.21,"America/New_York"],
  ["Auburn","Maine, USA",44.10,-70.23,"America/New_York"],
  ["Biddeford","Maine, USA",43.49,-70.45,"America/New_York"],
  ["Sanford","Maine, USA",43.44,-70.77,"America/New_York"],
  ["South Portland","Maine, USA",43.63,-70.29,"America/New_York"],
  ["Brunswick","Maine, USA",43.91,-69.97,"America/New_York"],
  ["Waterville","Maine, USA",44.55,-69.63,"America/New_York"],
  ["Presque Isle","Maine, USA",46.68,-68.01,"America/New_York"],
  ["Ellsworth","Maine, USA",44.54,-68.42,"America/New_York"],
  ["Bar Harbor","Maine, USA",44.39,-68.20,"America/New_York"],
  ["Belfast","Maine, USA",44.43,-69.01,"America/New_York"],
  ["Camden","Maine, USA",44.21,-69.06,"America/New_York"],
  ["Rockland","Maine, USA",44.10,-69.11,"America/New_York"],
  ["Houlton","Maine, USA",46.13,-67.84,"America/New_York"],
  ["Farmington","Maine, USA",44.67,-70.15,"America/New_York"],
  ["Skowhegan","Maine, USA",44.77,-69.72,"America/New_York"],
  ["Orono","Maine, USA",44.88,-68.67,"America/New_York"],
  ["Old Town","Maine, USA",44.93,-68.65,"America/New_York"],
  ["Hampden","Maine, USA",44.74,-68.84,"America/New_York"],
  ["Winterport","Maine, USA",44.66,-68.85,"America/New_York"],
  ["Orland","Maine, USA",44.58,-68.74,"America/New_York"],
  ["Castine","Maine, USA",44.39,-68.80,"America/New_York"],
  ["Blue Hill","Maine, USA",44.41,-68.59,"America/New_York"],
  ["Machias","Maine, USA",44.71,-67.46,"America/New_York"],
  ["Eastport","Maine, USA",44.91,-66.99,"America/New_York"],
  ["Calais","Maine, USA",45.19,-67.28,"America/New_York"],
  ["Kennebunk","Maine, USA",43.38,-70.48,"America/New_York"],
  ["York","Maine, USA",43.16,-70.65,"America/New_York"],
  ["Freeport","Maine, USA",43.86,-70.10,"America/New_York"],
  ["Bath","Maine, USA",43.91,-69.82,"America/New_York"],
  ["Gardiner","Maine, USA",44.23,-69.77,"America/New_York"],
  ["Rumford","Maine, USA",44.55,-70.55,"America/New_York"],
  ["Millinocket","Maine, USA",45.66,-68.71,"America/New_York"],
  ["Greenville","Maine, USA",45.46,-69.59,"America/New_York"],
  ["Rangeley","Maine, USA",44.97,-70.64,"America/New_York"],
  // ── New England & the Northeast ──
  ["Boston","Massachusetts, USA",42.36,-71.06,"America/New_York"],
  ["Worcester","Massachusetts, USA",42.26,-71.80,"America/New_York"],
  ["Springfield","Massachusetts, USA",42.10,-72.59,"America/New_York"],
  ["Cambridge","Massachusetts, USA",42.37,-71.11,"America/New_York"],
  ["Salem","Massachusetts, USA",42.52,-70.90,"America/New_York"],
  ["Providence","Rhode Island, USA",41.82,-71.41,"America/New_York"],
  ["Hartford","Connecticut, USA",41.76,-72.67,"America/New_York"],
  ["New Haven","Connecticut, USA",41.31,-72.92,"America/New_York"],
  ["Burlington","Vermont, USA",44.48,-73.21,"America/New_York"],
  ["Montpelier","Vermont, USA",44.26,-72.58,"America/New_York"],
  ["Portsmouth","New Hampshire, USA",43.08,-70.76,"America/New_York"],
  ["Concord","New Hampshire, USA",43.21,-71.54,"America/New_York"],
  ["Manchester","New Hampshire, USA",42.99,-71.46,"America/New_York"],
  ["New York City","New York, USA",40.71,-74.01,"America/New_York"],
  ["Buffalo","New York, USA",42.89,-78.88,"America/New_York"],
  ["Rochester","New York, USA",43.16,-77.61,"America/New_York"],
  ["Syracuse","New York, USA",43.05,-76.15,"America/New_York"],
  ["Albany","New York, USA",42.65,-73.76,"America/New_York"],
  ["Philadelphia","Pennsylvania, USA",39.95,-75.17,"America/New_York"],
  ["Pittsburgh","Pennsylvania, USA",40.44,-79.99,"America/New_York"],
  ["Baltimore","Maryland, USA",39.29,-76.61,"America/New_York"],
  ["Columbia","Maryland, USA",39.20,-76.86,"America/New_York"],
  ["Washington","District of Columbia, USA",38.91,-77.04,"America/New_York"],
  ["Richmond","Virginia, USA",37.54,-77.44,"America/New_York"],
  ["Norfolk","Virginia, USA",36.85,-76.29,"America/New_York"],
  // ── The rest of the United States ──
  ["Atlanta","Georgia, USA",33.75,-84.39,"America/New_York"],
  ["Savannah","Georgia, USA",32.08,-81.09,"America/New_York"],
  ["Charlotte","North Carolina, USA",35.23,-80.84,"America/New_York"],
  ["Raleigh","North Carolina, USA",35.78,-78.64,"America/New_York"],
  ["Asheville","North Carolina, USA",35.60,-82.32,"America/New_York"],
  ["Charleston","South Carolina, USA",32.78,-79.93,"America/New_York"],
  ["Columbia","South Carolina, USA",34.00,-81.03,"America/New_York"],
  ["Jacksonville","Florida, USA",30.33,-81.66,"America/New_York"],
  ["Miami","Florida, USA",25.76,-80.19,"America/New_York"],
  ["Orlando","Florida, USA",28.54,-81.38,"America/New_York"],
  ["Tampa","Florida, USA",27.95,-82.46,"America/New_York"],
  ["Key West","Florida, USA",24.56,-81.78,"America/New_York"],
  ["Nashville","Tennessee, USA",36.16,-86.78,"America/Chicago"],
  ["Memphis","Tennessee, USA",35.15,-90.05,"America/Chicago"],
  ["Knoxville","Tennessee, USA",35.96,-83.92,"America/New_York"],
  ["Louisville","Kentucky, USA",38.25,-85.76,"America/Kentucky/Louisville"],
  ["Lexington","Kentucky, USA",38.04,-84.50,"America/New_York"],
  ["Cincinnati","Ohio, USA",39.10,-84.51,"America/New_York"],
  ["Columbus","Ohio, USA",39.96,-83.00,"America/New_York"],
  ["Cleveland","Ohio, USA",41.50,-81.69,"America/New_York"],
  ["Indianapolis","Indiana, USA",39.77,-86.16,"America/Indiana/Indianapolis"],
  ["Chicago","Illinois, USA",41.88,-87.63,"America/Chicago"],
  ["Detroit","Michigan, USA",42.33,-83.05,"America/Detroit"],
  ["Grand Rapids","Michigan, USA",42.96,-85.67,"America/Detroit"],
  ["Milwaukee","Wisconsin, USA",43.04,-87.91,"America/Chicago"],
  ["Madison","Wisconsin, USA",43.07,-89.40,"America/Chicago"],
  ["Minneapolis","Minnesota, USA",44.98,-93.27,"America/Chicago"],
  ["Saint Paul","Minnesota, USA",44.95,-93.09,"America/Chicago"],
  ["Duluth","Minnesota, USA",46.79,-92.10,"America/Chicago"],
  ["St. Louis","Missouri, USA",38.63,-90.20,"America/Chicago"],
  ["Kansas City","Missouri, USA",39.10,-94.58,"America/Chicago"],
  ["New Orleans","Louisiana, USA",29.95,-90.07,"America/Chicago"],
  ["Baton Rouge","Louisiana, USA",30.45,-91.15,"America/Chicago"],
  ["Houston","Texas, USA",29.76,-95.37,"America/Chicago"],
  ["Dallas","Texas, USA",32.78,-96.80,"America/Chicago"],
  ["Austin","Texas, USA",30.27,-97.74,"America/Chicago"],
  ["San Antonio","Texas, USA",29.42,-98.49,"America/Chicago"],
  ["Fort Worth","Texas, USA",32.76,-97.33,"America/Chicago"],
  ["El Paso","Texas, USA",31.76,-106.49,"America/Denver"],
  ["Oklahoma City","Oklahoma, USA",35.47,-97.52,"America/Chicago"],
  ["Tulsa","Oklahoma, USA",36.15,-95.99,"America/Chicago"],
  ["Little Rock","Arkansas, USA",34.75,-92.29,"America/Chicago"],
  ["Jackson","Mississippi, USA",32.30,-90.18,"America/Chicago"],
  ["Birmingham","Alabama, USA",33.52,-86.80,"America/Chicago"],
  ["Denver","Colorado, USA",39.74,-104.98,"America/Denver"],
  ["Boulder","Colorado, USA",40.01,-105.27,"America/Denver"],
  ["Colorado Springs","Colorado, USA",38.83,-104.82,"America/Denver"],
  ["Santa Fe","New Mexico, USA",35.69,-105.94,"America/Denver"],
  ["Albuquerque","New Mexico, USA",35.08,-106.65,"America/Denver"],
  ["Taos","New Mexico, USA",36.44,-105.55,"America/Denver"],
  ["Phoenix","Arizona, USA",33.45,-112.07,"America/Phoenix"],
  ["Tucson","Arizona, USA",32.22,-110.97,"America/Phoenix"],
  ["Salt Lake City","Utah, USA",40.76,-111.89,"America/Denver"],
  ["Boise","Idaho, USA",43.62,-116.20,"America/Boise"],
  ["Las Vegas","Nevada, USA",36.17,-115.14,"America/Los_Angeles"],
  ["Reno","Nevada, USA",39.53,-119.81,"America/Los_Angeles"],
  ["Los Angeles","California, USA",34.05,-118.24,"America/Los_Angeles"],
  ["San Francisco","California, USA",37.77,-122.42,"America/Los_Angeles"],
  ["San Diego","California, USA",32.72,-117.16,"America/Los_Angeles"],
  ["Sacramento","California, USA",38.58,-121.49,"America/Los_Angeles"],
  ["San Jose","California, USA",37.34,-121.89,"America/Los_Angeles"],
  ["Portland","Oregon, USA",45.52,-122.68,"America/Los_Angeles"],
  ["Eugene","Oregon, USA",44.05,-123.09,"America/Los_Angeles"],
  ["Seattle","Washington, USA",47.61,-122.33,"America/Los_Angeles"],
  ["Spokane","Washington, USA",47.66,-117.43,"America/Los_Angeles"],
  ["Tacoma","Washington, USA",47.25,-122.44,"America/Los_Angeles"],
  ["Anchorage","Alaska, USA",61.22,-149.90,"America/Anchorage"],
  ["Juneau","Alaska, USA",58.30,-134.42,"America/Juneau"],
  ["Fairbanks","Alaska, USA",64.84,-147.72,"America/Anchorage"],
  ["Honolulu","Hawaii, USA",21.31,-157.86,"Pacific/Honolulu"],
  ["Fargo","North Dakota, USA",46.88,-96.79,"America/Chicago"],
  ["Sioux Falls","South Dakota, USA",43.55,-96.73,"America/Chicago"],
  ["Omaha","Nebraska, USA",41.26,-95.93,"America/Chicago"],
  ["Wichita","Kansas, USA",37.69,-97.34,"America/Chicago"],
  ["Billings","Montana, USA",45.78,-108.50,"America/Denver"],
  ["Bozeman","Montana, USA",45.68,-111.04,"America/Denver"],
  ["Cheyenne","Wyoming, USA",41.14,-104.82,"America/Denver"],
  // ── Canada ──
  ["Toronto","Ontario, Canada",43.65,-79.38,"America/Toronto"],
  ["Ottawa","Ontario, Canada",45.42,-75.70,"America/Toronto"],
  ["Montreal","Quebec, Canada",45.50,-73.57,"America/Toronto"],
  ["Quebec City","Quebec, Canada",46.81,-71.21,"America/Toronto"],
  ["Halifax","Nova Scotia, Canada",44.65,-63.57,"America/Halifax"],
  ["Fredericton","New Brunswick, Canada",45.96,-66.64,"America/Moncton"],
  ["Saint John","New Brunswick, Canada",45.27,-66.06,"America/Moncton"],
  ["St. John's","Newfoundland, Canada",47.56,-52.71,"America/St_Johns"],
  ["Winnipeg","Manitoba, Canada",49.90,-97.14,"America/Winnipeg"],
  ["Calgary","Alberta, Canada",51.05,-114.07,"America/Edmonton"],
  ["Edmonton","Alberta, Canada",53.55,-113.49,"America/Edmonton"],
  ["Vancouver","British Columbia, Canada",49.28,-123.12,"America/Vancouver"],
  ["Victoria","British Columbia, Canada",48.43,-123.37,"America/Vancouver"],
  // ── The wider world ──
  ["London","England",51.51,-0.13,"Europe/London"],
  ["Edinburgh","Scotland",55.95,-3.19,"Europe/London"],
  ["Cardiff","Wales",51.48,-3.18,"Europe/London"],
  ["Dublin","Ireland",53.35,-6.26,"Europe/Dublin"],
  ["Belfast","Northern Ireland",54.60,-5.93,"Europe/London"],
  ["Reykjavik","Iceland",64.15,-21.94,"Atlantic/Reykjavik"],
  ["Paris","France",48.86,2.35,"Europe/Paris"],
  ["Lyon","France",45.76,4.84,"Europe/Paris"],
  ["Marseille","France",43.30,5.37,"Europe/Paris"],
  ["Madrid","Spain",40.42,-3.70,"Europe/Madrid"],
  ["Barcelona","Spain",41.39,2.17,"Europe/Madrid"],
  ["Lisbon","Portugal",38.72,-9.14,"Europe/Lisbon"],
  ["Rome","Italy",41.90,12.50,"Europe/Rome"],
  ["Venice","Italy",45.44,12.32,"Europe/Rome"],
  ["Florence","Italy",43.77,11.25,"Europe/Rome"],
  ["Naples","Italy",40.85,14.27,"Europe/Rome"],
  ["Berlin","Germany",52.52,13.41,"Europe/Berlin"],
  ["Munich","Germany",48.14,11.58,"Europe/Berlin"],
  ["Hamburg","Germany",53.55,9.99,"Europe/Berlin"],
  ["Vienna","Austria",48.21,16.37,"Europe/Vienna"],
  ["Zurich","Switzerland",47.38,8.54,"Europe/Zurich"],
  ["Geneva","Switzerland",46.20,6.14,"Europe/Zurich"],
  ["Amsterdam","Netherlands",52.37,4.90,"Europe/Amsterdam"],
  ["Brussels","Belgium",50.85,4.35,"Europe/Brussels"],
  ["Copenhagen","Denmark",55.68,12.57,"Europe/Copenhagen"],
  ["Oslo","Norway",59.91,10.75,"Europe/Oslo"],
  ["Stockholm","Sweden",59.33,18.07,"Europe/Stockholm"],
  ["Helsinki","Finland",60.17,24.94,"Europe/Helsinki"],
  ["Warsaw","Poland",52.23,21.01,"Europe/Warsaw"],
  ["Krakow","Poland",50.06,19.94,"Europe/Warsaw"],
  ["Prague","Czechia",50.08,14.42,"Europe/Prague"],
  ["Budapest","Hungary",47.50,19.04,"Europe/Budapest"],
  ["Athens","Greece",37.98,23.73,"Europe/Athens"],
  ["Thessaloniki","Greece",40.64,22.94,"Europe/Athens"],
  ["Istanbul","Turkey",41.01,28.98,"Europe/Istanbul"],
  ["Jerusalem","Israel",31.77,35.22,"Asia/Jerusalem"],
  ["Tel Aviv","Israel",32.09,34.78,"Asia/Jerusalem"],
  ["Cairo","Egypt",30.04,31.24,"Africa/Cairo"],
  ["Alexandria","Egypt",31.20,29.92,"Africa/Cairo"],
  ["Marrakech","Morocco",31.63,-7.99,"Africa/Casablanca"],
  ["Lagos","Nigeria",6.52,3.37,"Africa/Lagos"],
  ["Nairobi","Kenya",-1.29,36.82,"Africa/Nairobi"],
  ["Cape Town","South Africa",-33.92,18.42,"Africa/Johannesburg"],
  ["Johannesburg","South Africa",-26.20,28.05,"Africa/Johannesburg"],
  ["Moscow","Russia",55.76,37.62,"Europe/Moscow"],
  ["Saint Petersburg","Russia",59.93,30.34,"Europe/Moscow"],
  ["Kyiv","Ukraine",50.45,30.52,"Europe/Kyiv"],
  ["Dubai","UAE",25.20,55.27,"Asia/Dubai"],
  ["Mumbai","India",19.08,72.88,"Asia/Kolkata"],
  ["Delhi","India",28.61,77.21,"Asia/Kolkata"],
  ["Kolkata","India",22.57,88.36,"Asia/Kolkata"],
  ["Chennai","India",13.08,80.27,"Asia/Kolkata"],
  ["Bengaluru","India",12.97,77.59,"Asia/Kolkata"],
  ["Kathmandu","Nepal",27.71,85.32,"Asia/Kathmandu"],
  ["Bangkok","Thailand",13.76,100.50,"Asia/Bangkok"],
  ["Singapore","Singapore",1.35,103.82,"Asia/Singapore"],
  ["Kuala Lumpur","Malaysia",3.14,101.69,"Asia/Kuala_Lumpur"],
  ["Jakarta","Indonesia",-6.21,106.85,"Asia/Jakarta"],
  ["Hong Kong","China",22.32,114.17,"Asia/Hong_Kong"],
  ["Beijing","China",39.90,116.40,"Asia/Shanghai"],
  ["Shanghai","China",31.23,121.47,"Asia/Shanghai"],
  ["Taipei","Taiwan",25.03,121.57,"Asia/Taipei"],
  ["Seoul","South Korea",37.57,126.98,"Asia/Seoul"],
  ["Tokyo","Japan",35.68,139.69,"Asia/Tokyo"],
  ["Kyoto","Japan",35.01,135.77,"Asia/Tokyo"],
  ["Osaka","Japan",34.69,135.50,"Asia/Tokyo"],
  ["Sydney","Australia",-33.87,151.21,"Australia/Sydney"],
  ["Melbourne","Australia",-37.81,144.96,"Australia/Melbourne"],
  ["Brisbane","Australia",-27.47,153.03,"Australia/Brisbane"],
  ["Perth","Australia",-31.95,115.86,"Australia/Perth"],
  ["Adelaide","Australia",-34.93,138.60,"Australia/Adelaide"],
  ["Auckland","New Zealand",-36.85,174.76,"Pacific/Auckland"],
  ["Wellington","New Zealand",-41.29,174.78,"Pacific/Auckland"],
  ["Mexico City","Mexico",19.43,-99.13,"America/Mexico_City"],
  ["Cancun","Mexico",21.16,-86.85,"America/Cancun"],
  ["Havana","Cuba",23.11,-82.37,"America/Havana"],
  ["San Juan","Puerto Rico",18.47,-66.11,"America/Puerto_Rico"],
  ["Sao Paulo","Brazil",-23.55,-46.63,"America/Sao_Paulo"],
  ["Rio de Janeiro","Brazil",-22.91,-43.17,"America/Sao_Paulo"],
  ["Buenos Aires","Argentina",-34.60,-58.38,"America/Argentina/Buenos_Aires"],
  ["Santiago","Chile",-33.45,-70.67,"America/Santiago"],
  ["Lima","Peru",-12.05,-77.04,"America/Lima"],
  ["Bogota","Colombia",4.71,-74.07,"America/Bogota"],
  ["Quito","Ecuador",-0.18,-78.47,"America/Guayaquil"]
];

// Lookup: exact-ish — case-insensitive, matches the bare town name or the
// "Name, Region" form the seeker typed. Returns {name, region, lat, lon, tz}.
window.HouseGazetteer = {
  entries: GAZETTEER.map(e => ({ name: e[0], region: e[1], lat: e[2], lon: e[3], tz: e[4] })),
  find(q) {
    if (!q) return null;
    const needle = String(q).trim().toLowerCase();
    if (!needle) return null;
    for (const e of this.entries) {
      if (e.name.toLowerCase() === needle) return e;
      if ((e.name + ', ' + e.region).toLowerCase() === needle) return e;
      if ((e.name + ' ' + e.region).toLowerCase() === needle) return e;
    }
    // A "Town, Anything" the list knows by its bare name.
    const head = needle.split(',')[0].trim();
    for (const e of this.entries) if (e.name.toLowerCase() === head) return e;
    return null;
  },
  // Reverse lookup, on-device: the nearest listed place to a pair of
  // coordinates, with the distance in km. Names the daily sky ("over
  // Bucksport") without the coordinates ever leaving the phone. The
  // caller decides how near is near enough to use the name.
  nearest(lat, lon) {
    if (lat == null || lon == null) return null;
    const rad = Math.PI / 180;
    let best = null, bestKm = Infinity;
    for (const e of this.entries) {
      const dLat = (e.lat - lat) * rad;
      const dLon = (e.lon - lon) * rad;
      const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat * rad) * Math.cos(e.lat * rad) * Math.sin(dLon / 2) ** 2;
      const km = 12742 * Math.asin(Math.sqrt(a));
      if (km < bestKm) { bestKm = km; best = e; }
    }
    return best ? { name: best.name, region: best.region, lat: best.lat, lon: best.lon, tz: best.tz, km: bestKm } : null;
  },
  suggest(q, limit) {
    if (!q) return [];
    const needle = String(q).trim().toLowerCase();
    if (!needle) return [];
    const out = [];
    for (const e of this.entries) {
      if (e.name.toLowerCase().startsWith(needle)) out.push(e);
      if (out.length >= (limit || 8)) break;
    }
    return out;
  }
};
