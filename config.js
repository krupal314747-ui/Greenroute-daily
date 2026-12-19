/**
 * GreenRoute Daily — Central Configuration & Assumptions
 * ============================================================================
 * ALL core constants, fuel prices, emission factors, transport modes, and
 * calculation parameters live in this single object so judges, developers,
 * or users can inspect and adjust assumptions transparently in one place.
 *
 * Units:
 *  - Currency: INR (₹)
 *  - Distance: km
 *  - Fuel quantities: L (petrol/diesel), kg (CNG), kWh (electricity)
 *  - Direct fuel emission factors: kg CO2 per unit (L / kg / kWh)
 *  - Shared/public transit emission factors: grams CO2 per passenger-km (g/pkm)
 */
window.GR = window.GR || {};

window.GR.CONFIG = Object.freeze({
  appName: 'GreenRoute Daily',
  version: '1.0.0',
  storageKey: 'greenroute_daily_v1',
  schemaVersion: 1,

  // ── Time & Trip Multipliers ───────────────────────────────────────────────
  weeksPerMonth: 4.33,         // 52 weeks / 12 months
  monthsPerYear: 12,
  defaultDaysPerWeek: 5,
  defaultTripsPerDay: 2,       // 2 = round-trip (to + from), 1 = one-way

  // ── Distance & Routing Fallbacks ──────────────────────────────────────────
  straightLineDetourFactor: 1.3, // Fallback when OSRM/GPS is unavailable
  osrmBaseUrl: 'https://router.project-osrm.org/route/v1',
  nominatimBaseUrl: 'https://nominatim.openstreetmap.org',
  photonBaseUrl: 'https://photon.komoot.io/api',
  mapDefaultCenter: [20.5937, 78.9629], // India fallback only if GPS & saved city are unavailable
  mapDefaultZoom: 5,
  mapCityZoom: 13,
  apiTimeoutMs: 9000,

  // ── Offline / Instant City & State Catalog (fallback & instant search) ────
  majorPlaces: [
    { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946, type: 'City' },
    { name: 'Mumbai', state: 'Maharashtra', lat: 19.0760, lng: 72.8777, type: 'City' },
    { name: 'New Delhi', state: 'Delhi', lat: 28.6139, lng: 77.2090, type: 'City' },
    { name: 'Delhi', state: 'Delhi', lat: 28.7041, lng: 77.1025, type: 'City' },
    { name: 'Hyderabad', state: 'Telangana', lat: 17.3850, lng: 78.4867, type: 'City' },
    { name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707, type: 'City' },
    { name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639, type: 'City' },
    { name: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567, type: 'City' },
    { name: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714, type: 'City' },
    { name: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873, type: 'City' },
    { name: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462, type: 'City' },
    { name: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673, type: 'City' },
    { name: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lng: 76.9558, type: 'City' },
    { name: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794, type: 'City' },
    { name: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577, type: 'City' },
    { name: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126, type: 'City' },
    { name: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882, type: 'City' },
    { name: 'Surat', state: 'Gujarat', lat: 21.1702, lng: 72.8311, type: 'City' },
    { name: 'Vadodara', state: 'Gujarat', lat: 22.3072, lng: 73.1812, type: 'City' },
    { name: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185, type: 'City' },
    { name: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.6480, type: 'City' },
    { name: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376, type: 'City' },
    { name: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lng: 85.8245, type: 'City' },
    { name: 'Guwahati', state: 'Assam', lat: 26.1445, lng: 91.7362, type: 'City' },
    { name: 'Thiruvananthapuram', state: 'Kerala', lat: 8.5241, lng: 76.9366, type: 'City' },
    { name: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lng: 78.1198, type: 'City' },
    { name: 'Mysuru', state: 'Karnataka', lat: 12.2958, lng: 76.6394, type: 'City' },
    { name: 'Mangaluru', state: 'Karnataka', lat: 12.9141, lng: 74.8560, type: 'City' },
    { name: 'Hubballi', state: 'Karnataka', lat: 15.3647, lng: 75.1240, type: 'City' },
    { name: 'Noida', state: 'Uttar Pradesh', lat: 28.5355, lng: 77.3910, type: 'City' },
    { name: 'Gurugram', state: 'Haryana', lat: 28.4595, lng: 77.0266, type: 'City' },
    { name: 'Ghaziabad', state: 'Uttar Pradesh', lat: 28.6692, lng: 77.4538, type: 'City' },
    { name: 'Faridabad', state: 'Haryana', lat: 28.4089, lng: 77.3178, type: 'City' },
    { name: 'Thane', state: 'Maharashtra', lat: 19.2183, lng: 72.9781, type: 'City' },
    { name: 'Navi Mumbai', state: 'Maharashtra', lat: 19.0330, lng: 73.0297, type: 'City' },
    { name: 'Nashik', state: 'Maharashtra', lat: 19.9975, lng: 73.7898, type: 'City' },
    { name: 'Chhatrapati Sambhajinagar (Aurangabad)', state: 'Maharashtra', lat: 19.8762, lng: 75.3433, type: 'City' },
    { name: 'Kolhapur', state: 'Maharashtra', lat: 16.7050, lng: 74.2433, type: 'City' },
    { name: 'Solapur', state: 'Maharashtra', lat: 17.6599, lng: 75.9064, type: 'City' },
    { name: 'Rajkot', state: 'Gujarat', lat: 22.3039, lng: 70.8022, type: 'City' },
    { name: 'Gandhinagar', state: 'Gujarat', lat: 23.2156, lng: 72.6369, type: 'City' },
    { name: 'Udaipur', state: 'Rajasthan', lat: 24.5854, lng: 73.7125, type: 'City' },
    { name: 'Jodhpur', state: 'Rajasthan', lat: 26.2389, lng: 73.0243, type: 'City' },
    { name: 'Kota', state: 'Rajasthan', lat: 25.2138, lng: 75.8648, type: 'City' },
    { name: 'Kanpur', state: 'Uttar Pradesh', lat: 26.4499, lng: 80.3319, type: 'City' },
    { name: 'Agra', state: 'Uttar Pradesh', lat: 27.1767, lng: 78.0081, type: 'City' },
    { name: 'Varanasi', state: 'Uttar Pradesh', lat: 25.3176, lng: 82.9739, type: 'City' },
    { name: 'Prayagraj', state: 'Uttar Pradesh', lat: 25.4358, lng: 81.8463, type: 'City' },
    { name: 'Meerut', state: 'Uttar Pradesh', lat: 28.9845, lng: 77.7064, type: 'City' },
    { name: 'Amritsar', state: 'Punjab', lat: 31.6340, lng: 74.8723, type: 'City' },
    { name: 'Ludhiana', state: 'Punjab', lat: 30.9010, lng: 75.8573, type: 'City' },
    { name: 'Jalandhar', state: 'Punjab', lat: 31.3260, lng: 75.5762, type: 'City' },
    { name: 'Dehradun', state: 'Uttarakhand', lat: 30.3165, lng: 78.0322, type: 'City' },
    { name: 'Ranchi', state: 'Jharkhand', lat: 23.3441, lng: 85.3096, type: 'City' },
    { name: 'Jamshedpur', state: 'Jharkhand', lat: 22.8046, lng: 86.2029, type: 'City' },
    { name: 'Dhanbad', state: 'Jharkhand', lat: 23.7957, lng: 86.4304, type: 'City' },
    { name: 'Raipur', state: 'Chhattisgarh', lat: 21.2514, lng: 81.6296, type: 'City' },
    { name: 'Bilaspur', state: 'Chhattisgarh', lat: 22.0797, lng: 82.1409, type: 'City' },
    { name: 'Cuttack', state: 'Odisha', lat: 20.4625, lng: 85.8830, type: 'City' },
    { name: 'Rourkela', state: 'Odisha', lat: 22.2604, lng: 84.8536, type: 'City' },
    { name: 'Gwalior', state: 'Madhya Pradesh', lat: 26.2183, lng: 78.1828, type: 'City' },
    { name: 'Jabalpur', state: 'Madhya Pradesh', lat: 23.1815, lng: 79.9864, type: 'City' },
    { name: 'Ujjain', state: 'Madhya Pradesh', lat: 23.1765, lng: 75.7885, type: 'City' },
    { name: 'Warangal', state: 'Telangana', lat: 17.9689, lng: 79.5941, type: 'City' },
    { name: 'Tirupati', state: 'Andhra Pradesh', lat: 13.6288, lng: 79.4192, type: 'City' },
    { name: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lng: 80.4365, type: 'City' },
    { name: 'Nellore', state: 'Andhra Pradesh', lat: 14.4426, lng: 79.9865, type: 'City' },
    { name: 'Kozhikode', state: 'Kerala', lat: 11.2588, lng: 75.7804, type: 'City' },
    { name: 'Thrissur', state: 'Kerala', lat: 10.5276, lng: 76.2144, type: 'City' },
    { name: 'Tiruchirappalli', state: 'Tamil Nadu', lat: 10.7905, lng: 78.7047, type: 'City' },
    { name: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lng: 78.1460, type: 'City' },
    { name: 'Vellore', state: 'Tamil Nadu', lat: 12.9165, lng: 79.1325, type: 'City' },
    { name: 'Panaji', state: 'Goa', lat: 15.4909, lng: 73.8278, type: 'City' },
    { name: 'Puducherry', state: 'Puducherry', lat: 11.9416, lng: 79.8083, type: 'City' },
    { name: 'Shimla', state: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734, type: 'City' },
    { name: 'Srinagar', state: 'Jammu & Kashmir', lat: 34.0837, lng: 74.7973, type: 'City' },
    { name: 'Jammu', state: 'Jammu & Kashmir', lat: 32.7266, lng: 74.8570, type: 'City' },
    { name: 'Siliguri', state: 'West Bengal', lat: 26.7271, lng: 88.3953, type: 'City' },
    { name: 'Shillong', state: 'Meghalaya', lat: 25.5788, lng: 91.8933, type: 'City' },
    { name: 'Imphal', state: 'Manipur', lat: 24.8170, lng: 93.9368, type: 'City' },
    { name: 'Aizawl', state: 'Mizoram', lat: 23.7271, lng: 92.7176, type: 'City' },
    { name: 'Agartala', state: 'Tripura', lat: 23.8315, lng: 91.2868, type: 'City' },
    { name: 'Gangtok', state: 'Sikkim', lat: 27.3389, lng: 88.6065, type: 'City' },
    { name: 'Itanagar', state: 'Arunachal Pradesh', lat: 27.0844, lng: 93.6053, type: 'City' },
    { name: 'Kohima', state: 'Nagaland', lat: 25.6751, lng: 94.1086, type: 'City' },
  ],

  // ── Equivalency Constants (for plain-words impact) ────────────────────────
  equivalencies: {
    kgCo2PerTreePerYear: 21,       // Mature urban tree absorption (~21 kg CO2/yr)
    petrolCarBaselineGPerKm: 165,  // Avg Indian petrol hatch/sedan (~16 km/L ≈ 144–180 g/km)
    kgCo2PerLitrePetrolRef: 2.31,  // Reference used to translate CO2 into petrol litres
    smartphoneChargeKgCo2: 0.008,  // ~11–12 Wh charge at 0.7 kg/kWh grid intensity
    caloriesWalkPerKm: 55,         // Approx. kcal burned walking 1 km
    caloriesCyclePerKm: 32,        // Approx. kcal burned cycling 1 km
  },

  // ── School Bus "Per Student" Comparison Defaults ──────────────────────────
  schoolBusDefaults: {
    studentsPerBus: 32,
    studentsPerCar: 1.5,           // Avg siblings/carpool occupancy if driven separately
    comparisonCarMileageKmPerL: 13.5, // City stop-and-go petrol car during school hours
    comparisonCarFuel: 'petrol',
    defaultMonthlyFeePerStudent: 2200, // ₹/month placeholder
    defaultBusMileageKmPerL: 4.2,  // Diesel school bus city stop-and-go mileage
  },

  // ── Refill / Charging Log Thresholds ──────────────────────────────────────
  refill: {
    mileageWarningDropPct: 15,     // Flag if real mileage is >= 15% worse than claimed
    mileageSevereDropPct: 25,      // Severe warning (red) if >= 25% worse
    mileageBetterNoticePct: 8,     // Celebrate if real mileage beats claimed by >= 8%
  },

  // ── Eco Score (0–100) Parameters ──────────────────────────────────────────
  ecoScore: {
    // At 0 g CO2/pkm -> 100 pts; at >= worstCaseGPerPkm -> 0 pts
    worstCaseGPerPkm: 240,
    greenThreshold: 70,            // 70–100 = Green
    amberThreshold: 40,            // 40–69  = Amber, <40 = Red
  },

  // ── Default Weighted Alternative Sliders ──────────────────────────────────
  defaultWeights: {
    time: 35,
    cost: 35,
    planet: 30,
  },

  // ── Distance Eligibility for Suggested Alternatives (one-way km) ─────────
  modeMaxRecommendedKm: {
    walk: 3.5,
    cycle: 12,
    ebike: 20,
    ev_scooter: 30,
    auto_rickshaw: 20,
  },

  // ── City Fuel & Energy Price Presets (Editable Placeholder Defaults) ──────
  // NOTE: No free reliable live Indian fuel API exists, so these are sensible
  // placeholder values. Users should update them to their local pump price.
  defaultCity: 'bengaluru',
  cityPresets: {
    bengaluru: { label: 'Bengaluru',  petrol: 111.68, diesel: 99.56, cng: 85.00, electricity: 6.75 },
    mumbai:    { label: 'Mumbai',     petrol: 111.21, diesel: 97.83, cng: 79.50, electricity: 7.50 },
    delhi:     { label: 'New Delhi',  petrol: 102.12,  diesel: 95.20, cng: 75.09, electricity: 6.00 },
    hyderabad: { label: 'Hyderabad',  petrol: 116.15, diesel: 104.23, cng: 89.00, electricity: 6.80 },
    chennai:   { label: 'Chennai',    petrol: 107.76, diesel: 99.55, cng: 87.00, electricity: 6.50 },
    pune:      { label: 'Pune',       petrol: 103.88, diesel: 90.41, cng: 83.50, electricity: 7.20 },
    kolkata:   { label: 'Kolkata',    petrol: 113.51, diesel: 99.82, cng: 85.00, electricity: 7.10 },
    ahmedabad: { label: 'Ahmedabad',  petrol: 94.44,  diesel: 90.11, cng: 79.00, electricity: 6.20 },
    kochi:     { label: 'Kochi',      petrol: 105.72, diesel: 94.68, cng: 86.00, electricity: 6.40 },
    jaipur:    { label: 'Jaipur',     petrol: 113.19, diesel: 98.25, cng: 85.50, electricity: 6.90 },
    custom:    { label: 'Custom',     petrol: 102.00, diesel: 90.00, cng: 82.00, electricity: 6.80 },
  },

  // ── Default Emission Factors (Editable in Settings) ───────────────────────
  // Source context: IPCC / MoEFCC / CEA India CO2 Baseline Database averages
  defaultEmissionFactors: {
    // Direct fuel factors (kg CO2 per unit)
    petrol:      2.31,   // kg CO2 / L (approx 2.3 kg/L)
    diesel:      2.68,   // kg CO2 / L
    cng:         2.70,   // kg CO2 / kg
    electricity: 0.70,   // kg CO2 / kWh (India grid average ~0.70 kg/kWh)

    // Public & shared transit factors (grams CO2 per passenger-km)
    school_bus:    35,   // g CO2 / pkm (diesel bus carrying ~32 students)
    city_bus:      68,   // g CO2 / pkm (typical urban bus avg load)
    metro:         28,   // g CO2 / pkm (Indian electric metro rail)
    auto_rickshaw: 95,   // g CO2 / pkm (CNG/LPG 3-wheeler, avg 1.5 riders)
    shared_cab:    105,  // g CO2 / pkm (carpool/shared cab, avg 2.5 riders)
    walk:          0,    // g CO2 / pkm
    cycle:         0,    // g CO2 / pkm
  },

  // ── Transport Mode Catalog (All 14 Required Modes) ────────────────────────
  // category: 'active' | 'private_ev' | 'private_fuel' | 'school' | 'public'
  // osrmProfile: 'foot' | 'bike' | 'car'
  modes: {
    walk: {
      id: 'walk',
      label: 'Walk',
      shortLabel: 'Walk',
      icon: 'footprints',
      category: 'active',
      fuelType: null,
      unit: null,
      osrmProfile: 'foot',
      avgSpeedKmh: 4.8,
      sustainable: true,
      defaultMileage: null,
      defaultFarePerTrip: 0,
      defaultMonthlyPass: 0,
      description: 'Zero fuel, zero emissions, great for short trips under 3.5 km.',
    },
    cycle: {
      id: 'cycle',
      label: 'Bicycle',
      shortLabel: 'Cycle',
      icon: 'bike',
      category: 'active',
      fuelType: null,
      unit: null,
      osrmProfile: 'bike',
      avgSpeedKmh: 14,
      sustainable: true,
      defaultMileage: null,
      defaultFarePerTrip: 0,
      defaultMonthlyPass: 0,
      description: 'Zero emissions, lowest cost, ideal up to 10–12 km.',
    },
    ebike: {
      id: 'ebike',
      label: 'E-Bike',
      shortLabel: 'E-Bike',
      icon: 'zap',
      category: 'private_ev',
      fuelType: 'electricity',
      unit: 'kWh',
      mileageUnit: 'km/kWh',
      osrmProfile: 'bike',
      avgSpeedKmh: 20,
      sustainable: true,
      defaultMileage: 65,          // ~1.5 kWh per 100 km
      description: 'Pedal-assist electric bicycle; ultra-cheap per km.',
    },
    ev_scooter: {
      id: 'ev_scooter',
      label: 'EV Scooter',
      shortLabel: 'EV Scooter',
      icon: 'ev-scooter',
      category: 'private_ev',
      fuelType: 'electricity',
      unit: 'kWh',
      mileageUnit: 'km/kWh',
      osrmProfile: 'car',
      avgSpeedKmh: 26,
      sustainable: true,
      defaultMileage: 36,          // ~2.8 kWh per 100 km (real city avg)
      description: 'Electric two-wheeler; low running cost and tailpipe-free.',
    },
    petrol_bike: {
      id: 'petrol_bike',
      label: 'Petrol Bike',
      shortLabel: 'Petrol Bike',
      icon: 'motorcycle',
      category: 'private_fuel',
      fuelType: 'petrol',
      unit: 'L',
      mileageUnit: 'km/L',
      osrmProfile: 'car',
      avgSpeedKmh: 28,
      sustainable: false,
      defaultMileage: 52,
      description: 'Two-wheeler commuter motorcycle or petrol scooter.',
    },
    petrol_car: {
      id: 'petrol_car',
      label: 'Petrol Car',
      shortLabel: 'Petrol Car',
      icon: 'car',
      category: 'private_fuel',
      fuelType: 'petrol',
      unit: 'L',
      mileageUnit: 'km/L',
      osrmProfile: 'car',
      avgSpeedKmh: 23,
      sustainable: false,
      defaultMileage: 15,
      description: 'Personal petrol hatchback, sedan, or SUV (solo driver).',
    },
    diesel_car: {
      id: 'diesel_car',
      label: 'Diesel Car',
      shortLabel: 'Diesel Car',
      icon: 'car',
      category: 'private_fuel',
      fuelType: 'diesel',
      unit: 'L',
      mileageUnit: 'km/L',
      osrmProfile: 'car',
      avgSpeedKmh: 23,
      sustainable: false,
      defaultMileage: 18,
      description: 'Personal diesel car (higher CO2 per litre than petrol).',
    },
    cng_car: {
      id: 'cng_car',
      label: 'CNG Car',
      shortLabel: 'CNG Car',
      icon: 'car-cng',
      category: 'private_fuel',
      fuelType: 'cng',
      unit: 'kg',
      mileageUnit: 'km/kg',
      osrmProfile: 'car',
      avgSpeedKmh: 23,
      sustainable: false,
      defaultMileage: 24,
      description: 'Compressed natural gas car; cheaper & cleaner than petrol.',
    },
    ev_car: {
      id: 'ev_car',
      label: 'EV Car',
      shortLabel: 'EV Car',
      icon: 'ev-car',
      category: 'private_ev',
      fuelType: 'electricity',
      unit: 'kWh',
      mileageUnit: 'km/kWh',
      osrmProfile: 'car',
      avgSpeedKmh: 23,
      sustainable: true,
      defaultMileage: 7.5,         // ~13.3 kWh per 100 km
      description: 'Battery electric car powered by grid or rooftop solar.',
    },
    school_bus: {
      id: 'school_bus',
      label: 'School Bus',
      shortLabel: 'School Bus',
      icon: 'bus-school',
      category: 'school',
      fuelType: 'diesel',
      unit: 'L',
      mileageUnit: 'km/L',
      osrmProfile: 'car',
      avgSpeedKmh: 19,
      sustainable: true,
      defaultMileage: 4.2,
      defaultFarePerTrip: 50,
      defaultMonthlyPass: 2200,
      description: 'Shared diesel/CNG/EV bus with student-level efficiency breakdown.',
    },
    city_bus: {
      id: 'city_bus',
      label: 'City Bus',
      shortLabel: 'City Bus',
      icon: 'bus',
      category: 'public',
      fuelType: null,
      unit: null,
      osrmProfile: 'car',
      avgSpeedKmh: 17,
      sustainable: true,
      defaultFarePerTrip: 20,      // Typical Indian city bus fare
      defaultMonthlyPass: 1050,
      farePerKmEstimate: 2.0,
      baseFareEstimate: 10,
      waitMinutes: 8,
      description: 'Public city bus; very affordable and low CO2 per rider.',
    },
    metro: {
      id: 'metro',
      label: 'Metro Rail',
      shortLabel: 'Metro',
      icon: 'train',
      category: 'public',
      fuelType: null,
      unit: null,
      osrmProfile: 'car',
      avgSpeedKmh: 34,
      sustainable: true,
      defaultFarePerTrip: 35,
      defaultMonthlyPass: 1400,
      farePerKmEstimate: 2.6,
      baseFareEstimate: 10,
      waitMinutes: 6,
      description: 'Electric rapid transit; beats traffic with minimal emissions.',
    },
    auto_rickshaw: {
      id: 'auto_rickshaw',
      label: 'Auto-Rickshaw',
      shortLabel: 'Auto',
      icon: 'auto',
      category: 'public',
      fuelType: null,
      unit: null,
      osrmProfile: 'car',
      avgSpeedKmh: 21,
      sustainable: false,
      defaultFarePerTrip: 120,
      defaultMonthlyPass: 0,
      farePerKmEstimate: 15,
      baseFareEstimate: 30,
      waitMinutes: 4,
      description: 'Metered 3-wheeler auto; convenient for first/last mile.',
    },
    shared_cab: {
      id: 'shared_cab',
      label: 'Shared Cab / Carpool',
      shortLabel: 'Shared Cab',
      icon: 'users-car',
      category: 'public',
      fuelType: null,
      unit: null,
      osrmProfile: 'car',
      avgSpeedKmh: 24,
      sustainable: true,
      defaultFarePerTrip: 85,
      defaultMonthlyPass: 0,
      farePerKmEstimate: 9.5,
      baseFareEstimate: 25,
      waitMinutes: 6,
      description: 'Carpool or ride-share splitting fuel & emissions across riders.',
    },
  },

  // Display order in mode picker
  modeOrder: [
    'walk', 'cycle', 'ebike', 'ev_scooter',
    'petrol_bike', 'petrol_car', 'diesel_car', 'cng_car', 'ev_car',
    'school_bus', 'city_bus', 'metro', 'auto_rickshaw', 'shared_cab',
  ],

  // Fuel type metadata for labels & units
  fuelMeta: {
    petrol:      { label: 'Petrol',      unit: 'L',   priceUnit: '₹/L',   efUnit: 'kg CO₂/L',   mileageUnit: 'km/L' },
    diesel:      { label: 'Diesel',      unit: 'L',   priceUnit: '₹/L',   efUnit: 'kg CO₂/L',   mileageUnit: 'km/L' },
    cng:         { label: 'CNG',         unit: 'kg',  priceUnit: '₹/kg',  efUnit: 'kg CO₂/kg',  mileageUnit: 'km/kg' },
    electricity: { label: 'Electricity', unit: 'kWh', priceUnit: '₹/kWh', efUnit: 'kg CO₂/kWh', mileageUnit: 'km/kWh' },
  },
});


// ── State / UT fuel-price presets + town → state lookup ─────────────────────
// Petrol & diesel differ mainly by STATE tax, so every town uses its state's
// preset. Petrol/diesel below are retail rates for the state's main city on
// 16 Dec 2026 (source: goodreturns.in via HDFC Sky) — prices vary ~₹1–2 inside
// a state and change often. States without a verified rate keep generic
// placeholders (approx:true). CNG & electricity are placeholders everywhere.
(function () {
  const CFG = window.GR.CONFIG;
  const presets = CFG.cityPresets;
  const generic = { petrol: 102.00, diesel: 90.00, cng: 82.00, electricity: 6.80 };
  const verified = {
    'Karnataka': [111.68, 99.56], 'Maharashtra': [111.21, 97.83], 'Delhi': [102.12, 95.20],
    'Telangana': [116.15, 104.23], 'Tamil Nadu': [107.76, 99.55], 'West Bengal': [113.51, 99.82],
    'Kerala': [115.49, 104.40], 'Haryana': [102.97, 95.64], 'Uttar Pradesh': [102.23, 95.71],
    'Chandigarh': [101.54, 89.47], 'Rajasthan': [113.19, 98.25], 'Odisha': [108.97, 100.68],
    'Bihar': [113.37, 99.36],
  };
  const STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana',
    'Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya',
    'Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh',
    'Uttarakhand','West Bengal','Andaman and Nicobar Islands','Chandigarh',
    'Dadra and Nagar Haveli and Daman and Diu','Delhi','Jammu and Kashmir','Ladakh','Lakshadweep','Puducherry'];
  const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  STATES.forEach((st) => {
    const v = verified[st];
    presets['state_' + slug(st)] = Object.assign(
      { label: st, state: st, isState: true, fuelVerified: !!v, approx: true },
      generic, v ? { petrol: v[0], diesel: v[1] } : {});
  });
  const aliases = { 'Odisha': ['orissa'], 'Puducherry': ['pondicherry'], 'Delhi': ['new delhi', 'nct'],
    'Uttarakhand': ['uttaranchal'], 'Andaman and Nicobar Islands': ['andaman'],
    'Dadra and Nagar Haveli and Daman and Diu': ['dadra', 'daman', 'diu'], 'Jammu and Kashmir': ['j&k', 'kashmir'] };
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matchers = [];
  STATES.forEach((st) => [st.toLowerCase()].concat(aliases[st] || []).forEach((n) =>
    matchers.push({ st, n, re: new RegExp('(^|[^a-z])' + esc(n) + '([^a-z]|$)') })));
  matchers.sort((a, b) => b.n.length - a.n.length);
  /** Returns the preset key of the state named in free text (e.g. a place's display name), or null. */
  window.GR.stateKeyFromText = function (text) {
    const t = String(text || '').toLowerCase();
    for (const m of matchers) if (m.re.test(t)) return 'state_' + slug(m.st);
    return null;
  };
})();
