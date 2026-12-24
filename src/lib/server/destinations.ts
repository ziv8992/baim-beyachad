// Popular destinations from Ben Gurion airport (TLV), for the weekly price refresh.
// code: the destination airport (Ignav). hotelQuery: the Google Hotels search (SerpApi).
export type Destination = { destination: string; country: string; code: string; hotelQuery: string };

export const DESTINATIONS: Destination[] = [
  { destination: "אתונה", country: "יוון", code: "ATH", hotelQuery: "Athens, Greece" },
  { destination: "רודוס", country: "יוון", code: "RHO", hotelQuery: "Rhodes Town, Greece" },
  { destination: "סלוניקי", country: "יוון", code: "SKG", hotelQuery: "Thessaloniki, Greece" },
  { destination: "כרתים", country: "יוון", code: "HER", hotelQuery: "Heraklion, Crete, Greece" },
  { destination: "לרנקה", country: "קפריסין", code: "LCA", hotelQuery: "Larnaca, Cyprus" },
  { destination: "פאפוס", country: "קפריסין", code: "PFO", hotelQuery: "Paphos, Cyprus" },
  { destination: "רומא", country: "איטליה", code: "FCO", hotelQuery: "Rome, Italy" },
  { destination: "מילאנו", country: "איטליה", code: "MXP", hotelQuery: "Milan, Italy" },
  { destination: "ברצלונה", country: "ספרד", code: "BCN", hotelQuery: "Barcelona, Spain" },
  { destination: "מדריד", country: "ספרד", code: "MAD", hotelQuery: "Madrid, Spain" },
  { destination: "פריז", country: "צרפת", code: "CDG", hotelQuery: "Paris, France" },
  { destination: "לונדון", country: "בריטניה", code: "LHR", hotelQuery: "London, United Kingdom" },
  { destination: "אמסטרדם", country: "הולנד", code: "AMS", hotelQuery: "Amsterdam, Netherlands" },
  { destination: "ברלין", country: "גרמניה", code: "BER", hotelQuery: "Berlin, Germany" },
  { destination: "פראג", country: "צ'כיה", code: "PRG", hotelQuery: "Prague, Czech Republic" },
  { destination: "בודפשט", country: "הונגריה", code: "BUD", hotelQuery: "Budapest, Hungary" },
  { destination: "וינה", country: "אוסטריה", code: "VIE", hotelQuery: "Vienna, Austria" },
  { destination: "ליסבון", country: "פורטוגל", code: "LIS", hotelQuery: "Lisbon, Portugal" },
  { destination: "בוקרשט", country: "רומניה", code: "OTP", hotelQuery: "Bucharest, Romania" },
  { destination: "סופיה", country: "בולגריה", code: "SOF", hotelQuery: "Sofia, Bulgaria" },
  { destination: "טביליסי", country: "גאורגיה", code: "TBS", hotelQuery: "Tbilisi, Georgia" },
  { destination: "דובאי", country: "איחוד האמירויות", code: "DXB", hotelQuery: "Dubai, United Arab Emirates" },
];

export const ORIGIN = "TLV";
export const NIGHTS = 4;
/** People in one hotel room: the hotel price per person is the room total divided by this. */
export const PEOPLE_PER_ROOM = 2;
