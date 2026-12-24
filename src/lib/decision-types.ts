// The shape of the decision screen, shared by the route (server) and the page (browser).

export type FlightLegInfo = { carrier: string; flights: string[]; from: string; to: string; departs: string; arrives: string; stops: number };

export type LiveCheck = {
  /** ok: flight and hotel checked now. partial: one of them (the other from the table). failed: neither. */
  status: "ok" | "partial" | "failed";
  checkedAt: string; // timestamp
  flight: number | null; // per person, now
  hotel: number | null; // per person (room / 2), now
  flightInfo: { outbound: FlightLegInfo; inbound: FlightLegInfo } | null;
  hotelUrl: string | null;
};

export type Decision = {
  tripName: string;
  isOrganizer: boolean;
  chosen: null | {
    packageId: number;
    destination: string;
    country: string;
    departDate: string;
    returnDate: string;
    nights: number;
    hotelName: string | null;
    hotelRating: number | null;
    /** From the packages table, with its check time. */
    table: { price: number; flight: number; hotel: number; checkedAt: string; isTest: boolean };
    live: LiveCheck;
    /** The price shown: live where it worked, the table's where it didn't. */
    price: number;
    flightLink: string | null; // a search for the same route and dates (fallback)
    hotelLink: string | null;
    fits: string[]; // userIds, at this price
    filledCount: number;
    /** Members free on these dates whose max is below the price. rose: it was within their max at the table price. */
    overMax: { userId: string; name: string; max: number; rose: boolean }[];
    /** The next option, when the price rose above someone's max. Table price. */
    alternative: null | {
      packageId: number;
      destination: string;
      country: string;
      departDate: string;
      returnDate: string;
      price: number;
      checkedAt: string;
      fitsCount: number;
      /** Of the people now over their max, who this one fits. */
      bringsBack: string[];
    };
  };
};
