export const DEFAULT_CENTER = [28.6315, 77.2167]; // Connaught Place, New Delhi

export const PLACES = [
  { id: 'cp', name: 'Connaught Place', address: 'Inner Circle, Block B, New Delhi 110001', area: 'Central Delhi', coords: [28.6315, 77.2167], tag: 'Popular' },
  { id: 'india-gate', name: 'India Gate', address: 'Kartavya Path, India Gate, New Delhi 110001', area: 'Central Delhi', coords: [28.6129, 77.2295], tag: 'Landmark' },
  { id: 'ndls', name: 'New Delhi Railway Station', address: 'Bhavbhuti Marg, Ajmeri Gate Side, New Delhi', area: 'Transit', coords: [28.6428, 77.2197], tag: 'Station' },
  { id: 'igi-t3', name: 'IGI Airport Terminal 3', address: 'Indira Gandhi International Airport, New Delhi', area: 'Airport', coords: [28.5562, 77.0844], tag: 'Airport' },
  { id: 'hauz-khas', name: 'Hauz Khas Village', address: 'Deer Park Rd, Hauz Khas, New Delhi 110016', area: 'South Delhi', coords: [28.5535, 77.1942], tag: 'Popular' },
  { id: 'saket', name: 'Select Citywalk Mall', address: 'Saket District Centre, New Delhi 110017', area: 'South Delhi', coords: [28.5286, 77.2190], tag: 'Mall' },
  { id: 'cyberhub', name: 'DLF CyberHub', address: 'DLF Cyber City, Phase 2, Gurugram', area: 'Gurugram', coords: [28.4950, 77.0895], tag: 'Work Hub' },
  { id: 'noida-18', name: 'Noida Sector 18', address: 'Atta Market & DLF Mall of India, Noida', area: 'Noida', coords: [28.5708, 77.3260], tag: 'Mall' },
  { id: 'aiims', name: 'AIIMS Metro Gate 2', address: 'Sri Aurobindo Marg, Ansari Nagar, New Delhi', area: 'South Delhi', coords: [28.5672, 77.2100], tag: 'Metro' },
  { id: 'karol-bagh', name: 'Karol Bagh Market', address: 'Ajmal Khan Road, Karol Bagh, New Delhi', area: 'Central Delhi', coords: [28.6519, 77.1905], tag: 'Market' },
  { id: 'lajpat', name: 'Lajpat Nagar Central Market', address: 'Block I, Lajpat Nagar II, New Delhi', area: 'South Delhi', coords: [28.5677, 77.2433], tag: 'Market' },
  { id: 'rajiv-chowk', name: 'Rajiv Chowk Metro Gate 6', address: 'Yellow & Blue Line Interchange, CP', area: 'Metro', coords: [28.6328, 77.2197], tag: 'Metro' },
  { id: 'chanakyapuri', name: 'Chanakyapuri Diplomatic Enclave', address: 'Shanti Path, Chanakyapuri, New Delhi', area: 'Central Delhi', coords: [28.5942, 77.1852], tag: 'Quiet Zone' },
  { id: 'golf-course', name: 'Golf Course Road Rapid Metro', address: 'Sector 43, Gurugram, Haryana', area: 'Gurugram', coords: [28.4567, 77.0972], tag: 'Work Hub' },
  { id: 'aerocity', name: 'Aerocity Hospitality District', address: 'Worldmark 1, Aerocity, New Delhi', area: 'Airport', coords: [28.5506, 77.1213], tag: 'Popular' },
  { id: 'lodhi', name: 'Lodhi Garden Gate 1', address: 'Lodhi Road, New Delhi 110003', area: 'Central Delhi', coords: [28.5931, 77.2197], tag: 'Landmark' },
];

export const RENTAL_PACKAGES = [
  { id: '1h-10', label: '1 hr', hours: 1, km: 10, subtitle: 'Quick errands' },
  { id: '2h-20', label: '2 hrs', hours: 2, km: 20, subtitle: 'Meetings & stops' },
  { id: '4h-40', label: '4 hrs', hours: 4, km: 40, subtitle: 'Half-day city run' },
  { id: '8h-80', label: '8 hrs', hours: 8, km: 80, subtitle: 'Full-day chauffeur' },
];

export const OUTSTATION_DESTINATIONS = [
  { id: 'os-mathura', name: 'Mathura', state: 'Uttar Pradesh', address: 'Mathura Junction, UP', distanceKm: 162, durationMin: 185, coords: [27.4924, 77.6737], tag: 'Temple City' },
  { id: 'os-haridwar', name: 'Haridwar', state: 'Uttarakhand', address: 'Har Ki Pauri, Haridwar, UK', distanceKm: 224, durationMin: 270, coords: [29.9457, 78.1642], tag: 'Scenic' },
  { id: 'os-agra', name: 'Agra', state: 'Uttar Pradesh', address: 'Taj East Gate Rd, Agra, UP', distanceKm: 233, durationMin: 230, coords: [27.1767, 78.0081], tag: 'Popular' },
  { id: 'os-chandigarh', name: 'Chandigarh', state: 'Punjab / Haryana', address: 'Sector 17 Plaza, Chandigarh', distanceKm: 252, durationMin: 290, coords: [30.7333, 76.7794], tag: 'Business' },
  { id: 'os-jaipur', name: 'Jaipur', state: 'Rajasthan', address: 'MI Road, Pink City, Jaipur, RJ', distanceKm: 280, durationMin: 315, coords: [26.9124, 75.7873], tag: 'Weekend' },
];

export const VEHICLE_FLEET = [
  { id: 'moto', name: 'Moto', tagline: 'Beat traffic fast', description: 'Bike rider · Helmet included', capacity: 1, baseFare: 18, perKm: 6.5, perMin: 1.0, minFare: 25, speedKmh: 28, baseEtaMin: 2, co2PerKm: 0.03, badge: 'Fastest', badgeTone: 'signal', rentalHourly: null, outstationPerKm: null },
  { id: 'auto', name: 'Auto', tagline: 'Everyday city hop', description: 'Fixed metered-style fare', capacity: 3, baseFare: 28, perKm: 9.5, perMin: 1.4, minFare: 40, speedKmh: 22, baseEtaMin: 3, co2PerKm: 0.06, badge: 'No Surge', badgeTone: 'transit', rentalHourly: null, outstationPerKm: null },
  { id: 'ev', name: 'EV Eco', tagline: 'Zero-emission AC cab', description: 'Electric hatchback', capacity: 4, baseFare: 42, perKm: 11.5, perMin: 1.9, minFare: 65, speedKmh: 25, baseEtaMin: 5, co2PerKm: 0.0, badge: 'Zero CO₂', badgeTone: 'transit', rentalHourly: 299, outstationPerKm: 11.5, extraKmRate: 13, extraMinRate: 2 },
  { id: 'go', name: 'Cab Go', tagline: 'Compact AC rides', description: 'Everyday hatchbacks', capacity: 4, baseFare: 45, perKm: 12.5, perMin: 2.0, minFare: 70, speedKmh: 25, baseEtaMin: 3, co2PerKm: 0.14, badge: 'Popular', badgeTone: 'neutral', rentalHourly: 269, outstationPerKm: 12, extraKmRate: 14, extraMinRate: 2 },
  { id: 'premier', name: 'Premier', tagline: 'Sedans · Extra legroom', description: 'Top-rated sedans', capacity: 4, baseFare: 65, perKm: 16.0, perMin: 2.6, minFare: 110, speedKmh: 26, baseEtaMin: 4, co2PerKm: 0.16, badge: null, badgeTone: 'neutral', rentalHourly: 369, outstationPerKm: 14.5, extraKmRate: 16, extraMinRate: 2.5 },
  { id: 'xl', name: 'XL SUV', tagline: 'Groups & luggage', description: '6-seater SUVs', capacity: 6, baseFare: 95, perKm: 21.0, perMin: 3.4, minFare: 160, speedKmh: 24, baseEtaMin: 6, co2PerKm: 0.22, badge: null, badgeTone: 'neutral', rentalHourly: 499, outstationPerKm: 19.5, extraKmRate: 20, extraMinRate: 3 },
];

export const PROMO_CODES = [
  { code: 'RIDEFIRST', title: '30% off your ride', subtitle: 'Up to ₹60 off · Valid on Daily rides', type: 'percent', value: 30, maxDiscount: 60, minFare: 50, appliesTo: null },
  { code: 'ECORIDE', title: 'Flat ₹25 off Green Rides', subtitle: 'Valid on Moto & EV Eco trips', type: 'flat', value: 25, maxDiscount: 25, minFare: 30, appliesTo: ['moto', 'ev'] },
  { code: 'SAVE40', title: 'Flat ₹40 off longer trips', subtitle: 'Minimum ride fare ₹150', type: 'flat', value: 40, maxDiscount: 40, minFare: 150, appliesTo: null },
];

export const PAYMENT_METHODS = [
  { id: 'wallet', type: 'wallet', label: 'RideFlow Wallet', subtitle: 'Instant zero-fee checkout' },
  { id: 'paylater', type: 'paylater', label: 'RideFlow PayLater', subtitle: 'Postpaid · Pay once a month' },
  { id: 'upi', type: 'upi', label: 'UPI', subtitle: 'GPay, PhonePe, Paytm' },
  { id: 'card', type: 'card', label: 'Debit / Credit Card', subtitle: 'Visa, Mastercard, RuPay' },
  { id: 'cash', type: 'cash', label: 'Cash', subtitle: 'Pay captain after trip' },
];

export const NOTE_CHIPS = ['I am at the main gate', 'Have 2 cabin bags', 'Near metro exit', 'Exact cash available'];
export const CHAT_QUICK_REPLIES = ["I'm at the pickup pin", 'Please wait 2 mins', 'Call when you arrive', 'Near the main gate'];
export const CANCEL_REASONS = ['Driver is taking too long', 'Changed my mind / plans', 'Booked by mistake', 'Driver asked me to cancel', 'Pickup location issue', 'Change in schedule'];
export const COMPLIMENT_TAGS = ['Smooth driving', 'Clean vehicle', 'On-time pickup', 'Polite & respectful', 'Great route', 'Safety focused'];
