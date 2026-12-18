export type BangladeshDivision =
  | 'Dhaka'
  | 'Chattogram'
  | 'Rajshahi'
  | 'Khulna'
  | 'Barishal'
  | 'Sylhet'
  | 'Rangpur'
  | 'Mymensingh';

export interface UpazilaLocation {
  name: string;
  district: string;
  division: BangladeshDivision;
  lat: number;
  lon: number;
  isExactCoord: boolean;
}

export interface DistrictLocation {
  name: string;
  division: BangladeshDivision;
  lat: number;
  lon: number;
  upazilas: UpazilaLocation[];
}

export const BANGLADESH_DIVISIONS: BangladeshDivision[] = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Sylhet',
  'Rangpur',
  'Mymensingh',
];

type RawUpazila = string | [string, number, number];

interface RawDistrictEntry {
  division: BangladeshDivision;
  name: string;
  lat: number;
  lon: number;
  upazilas: RawUpazila[];
}

const RAW_DISTRICTS: RawDistrictEntry[] = [
  // ================= DHAKA DIVISION (13 Districts) =================
  {
    division: 'Dhaka',
    name: 'Dhaka',
    lat: 23.8103,
    lon: 90.4125,
    upazilas: [
      ['Dhamrai', 23.911, 90.214],
      ['Dohar', 23.595, 90.123],
      ['Keraniganj', 23.686, 90.351],
      ['Nawabganj', 23.662, 90.168],
      ['Savar', 23.858, 90.267],
    ],
  },
  {
    division: 'Dhaka',
    name: 'Faridpur',
    lat: 23.607,
    lon: 89.8429,
    upazilas: [
      'Alfadanga',
      ['Bhanga', 23.386, 89.983],
      'Boalmari',
      'Charbhadrasan',
      ['Faridpur Sadar', 23.607, 89.843],
      'Madhukhali',
      'Nagarkanda',
      'Sadarpur',
      'Saltha',
    ],
  },
  {
    division: 'Dhaka',
    name: 'Gazipur',
    lat: 24.0022,
    lon: 90.4264,
    upazilas: [
      ['Gazipur Sadar', 24.002, 90.426],
      ['Kaliakair', 24.075, 90.216],
      ['Kaliganj', 23.925, 90.567],
      ['Kapasia', 24.104, 90.571],
      ['Sreepur', 24.201, 90.471],
    ],
  },
  {
    division: 'Dhaka',
    name: 'Gopalganj',
    lat: 23.0051,
    lon: 89.8266,
    upazilas: [
      ['Gopalganj Sadar', 23.005, 89.827],
      'Kashiani',
      'Kotalipara',
      'Muksudpur',
      ['Tungipara', 22.899, 89.883],
    ],
  },
  {
    division: 'Dhaka',
    name: 'Kishoreganj',
    lat: 24.4449,
    lon: 90.7765,
    upazilas: [
      ['Austagram', 24.267, 91.117],
      'Bajitpur',
      ['Bhairab', 24.052, 90.985],
      'Hossainpur',
      'Itna',
      'Karimganj',
      'Katiadi',
      ['Kishoreganj Sadar', 24.445, 90.777],
      'Kuliarchar',
      'Mithamain',
      'Nikli',
      'Pakundia',
      'Tarail',
    ],
  },
  {
    division: 'Dhaka',
    name: 'Madaripur',
    lat: 23.1641,
    lon: 90.1897,
    upazilas: [
      ['Kalkini', 23.068, 90.239],
      ['Madaripur Sadar', 23.164, 90.19],
      'Rajoir',
      ['Shibchar', 23.356, 90.165],
      'Dasar',
    ],
  },
  {
    division: 'Dhaka',
    name: 'Manikganj',
    lat: 23.8617,
    lon: 90.0003,
    upazilas: [
      'Daulatpur',
      'Ghior',
      'Harirampur',
      ['Manikganj Sadar', 23.862, 90.0],
      'Saturia',
      ['Shivalaya', 23.834, 89.795],
      'Singair',
    ],
  },
  {
    division: 'Dhaka',
    name: 'Munshiganj',
    lat: 23.5422,
    lon: 90.5305,
    upazilas: [
      'Gazaria',
      'Lohajang',
      ['Munshiganj Sadar', 23.542, 90.531],
      'Sirajdikhan',
      ['Sreenagar', 23.539, 90.293],
      'Tongibari',
    ],
  },
  {
    division: 'Dhaka',
    name: 'Narayanganj',
    lat: 23.6238,
    lon: 90.5,
    upazilas: [
      ['Araihazar', 23.792, 90.654],
      'Bandar',
      ['Narayanganj Sadar', 23.624, 90.5],
      ['Rupganj', 23.792, 90.517],
      ['Sonargaon', 23.65, 90.6],
    ],
  },
  {
    division: 'Dhaka',
    name: 'Narsingdi',
    lat: 23.9322,
    lon: 90.7151,
    upazilas: [
      ['Belabo', 24.099, 90.85],
      'Monohardi',
      ['Narsingdi Sadar', 23.932, 90.715],
      'Palash',
      'Raipura',
      'Shibpur',
    ],
  },
  {
    division: 'Dhaka',
    name: 'Rajbari',
    lat: 23.7574,
    lon: 89.6445,
    upazilas: [
      'Baliakandi',
      ['Goalanda', 23.733, 89.761],
      'Kalukhali',
      ['Pangsha', 23.791, 89.423],
      ['Rajbari Sadar', 23.757, 89.645],
    ],
  },
  {
    division: 'Dhaka',
    name: 'Shariatpur',
    lat: 23.2423,
    lon: 90.4348,
    upazilas: [
      'Bhedarganj',
      'Damudya',
      'Gosairhat',
      ['Naria', 23.297, 90.405],
      ['Shariatpur Sadar', 23.242, 90.435],
      'Zajira',
    ],
  },
  {
    division: 'Dhaka',
    name: 'Tangail',
    lat: 24.2513,
    lon: 89.9167,
    upazilas: [
      'Basail',
      'Bhuapur',
      'Delduar',
      'Dhanbari',
      'Ghatail',
      'Gopalpur',
      ['Kalihati', 24.383, 90.008],
      ['Madhupur', 24.617, 90.025],
      ['Mirzapur', 24.104, 90.097],
      'Nagarpur',
      ['Sakhipur', 24.316, 90.175],
      ['Tangail Sadar', 24.251, 89.917],
    ],
  },

  // ================= CHATTOGRAM DIVISION (11 Districts) =================
  {
    division: 'Chattogram',
    name: 'Bandarban',
    lat: 22.1953,
    lon: 92.2184,
    upazilas: [
      'Ali Kadam',
      ['Bandarban Sadar', 22.195, 92.218],
      ['Lama', 21.775, 92.201],
      ['Naikhongchhari', 21.417, 92.183],
      'Rowangchhari',
      'Ruma',
      ['Thanchi', 21.783, 92.417],
    ],
  },
  {
    division: 'Chattogram',
    name: 'Brahmanbaria',
    lat: 23.9571,
    lon: 91.1119,
    upazilas: [
      'Akhaura',
      ['Ashuganj', 24.034, 91.012],
      'Bancharampur',
      'Bijoynagar',
      ['Brahmanbaria Sadar', 23.957, 91.112],
      'Kasba',
      ['Nabinagar', 23.888, 90.971],
      'Nasirnagar',
      'Sarail',
    ],
  },
  {
    division: 'Chattogram',
    name: 'Chandpur',
    lat: 23.2333,
    lon: 90.6713,
    upazilas: [
      ['Chandpur Sadar', 23.233, 90.671],
      'Faridganj',
      'Haimchar',
      'Haziganj',
      ['Kachua', 23.35, 90.892],
      'Matlab Dakshin',
      'Matlab Uttar',
      'Shahrasti',
    ],
  },
  {
    division: 'Chattogram',
    name: 'Chattogram',
    lat: 22.3569,
    lon: 91.7832,
    upazilas: [
      ['Anwara', 22.217, 91.908],
      'Banshkhali',
      'Boalkhali',
      'Chandanaish',
      ['Fatikchhari', 22.683, 91.79],
      'Hathazari',
      'Lohagara',
      ['Mirsharai', 22.772, 91.576],
      ['Patiya', 22.295, 91.979],
      'Rangunia',
      'Raozan',
      ['Sandwip', 22.487, 91.443],
      'Satkania',
      ['Sitakunda', 22.62, 91.658],
    ],
  },
  {
    division: 'Chattogram',
    name: "Cox's Bazar",
    lat: 21.4272,
    lon: 92.0058,
    upazilas: [
      ['Chakaria', 21.766, 92.078],
      ["Cox's Bazar Sadar", 21.427, 92.006],
      'Eidgaon',
      ['Kutubdia', 21.817, 91.858],
      'Maheshkhali',
      'Pekua',
      'Ramu',
      ['Teknaf', 20.867, 92.3],
      ['Ukhia', 21.242, 92.1],
    ],
  },
  {
    division: 'Chattogram',
    name: 'Cumilla',
    lat: 23.4607,
    lon: 91.1809,
    upazilas: [
      'Barura',
      'Brahmanpara',
      'Burichang',
      ['Chandina', 23.489, 91.015],
      ['Chauddagram', 23.225, 91.317],
      ['Cumilla Adarsha Sadar', 23.461, 91.181],
      'Cumilla Sadar Dakshin',
      ['Daudkandi', 23.533, 90.717],
      'Debidwar',
      'Homna',
      ['Laksam', 23.24, 91.121],
      'Lalmai',
      'Meghna',
      'Monohorgonj',
      'Muradnagar',
      'Nangalkot',
      'Titas',
    ],
  },
  {
    division: 'Chattogram',
    name: 'Feni',
    lat: 23.0159,
    lon: 91.3976,
    upazilas: [
      'Chhagalnaiya',
      'Daganbhuiyan',
      ['Feni Sadar', 23.016, 91.398],
      'Fulgazi',
      'Parshuram',
      ['Sonagazi', 22.85, 91.392],
    ],
  },
  {
    division: 'Chattogram',
    name: 'Khagrachhari',
    lat: 23.1193,
    lon: 91.9847,
    upazilas: [
      'Dighinala',
      'Guimara',
      ['Khagrachhari Sadar', 23.119, 91.985],
      'Lakshmichhari',
      'Mahalchhari',
      'Manikchhari',
      'Matiranga',
      'Panchhari',
      ['Ramgarh', 22.976, 91.701],
    ],
  },
  {
    division: 'Chattogram',
    name: 'Lakshmipur',
    lat: 22.9447,
    lon: 90.8282,
    upazilas: [
      'Kamalnagar',
      ['Lakshmipur Sadar', 22.945, 90.828],
      'Raipur',
      'Ramganj',
      ['Ramgati', 22.65, 90.983],
    ],
  },
  {
    division: 'Chattogram',
    name: 'Noakhali',
    lat: 22.8696,
    lon: 91.0994,
    upazilas: [
      'Begumganj',
      'Chatkhil',
      'Companiganj',
      ['Hatiya', 22.367, 91.117],
      'Kabirhat',
      ['Noakhali Sadar', 22.87, 91.099],
      'Senbagh',
      'Sonaimuri',
      'Subarnachar',
    ],
  },
  {
    division: 'Chattogram',
    name: 'Rangamati',
    lat: 22.6533,
    lon: 92.1789,
    upazilas: [
      ['Bagaichhari', 23.225, 92.192],
      'Barkal',
      'Belaichhari',
      'Juraichhari',
      ['Kaptai', 22.495, 92.225],
      'Kawkhali',
      'Langadu',
      'Naniarchar',
      'Rajasthali',
      ['Rangamati Sadar', 22.653, 92.179],
    ],
  },

  // ================= RAJSHAHI DIVISION (8 Districts) =================
  {
    division: 'Rajshahi',
    name: 'Bogura',
    lat: 24.8465,
    lon: 89.3773,
    upazilas: [
      'Adamdighi',
      ['Bogura Sadar', 24.847, 89.377],
      ['Dhunat', 24.685, 89.535],
      'Dhupchanchia',
      'Gabtali',
      'Kahaloo',
      'Nandigram',
      ['Sariakandi', 24.89, 89.575],
      'Shajahanpur',
      ['Sherpur', 24.671, 89.419],
      ['Shibganj', 25.016, 89.317],
      'Sonatala',
    ],
  },
  {
    division: 'Rajshahi',
    name: 'Chapainawabganj',
    lat: 24.5965,
    lon: 88.2775,
    upazilas: [
      ['Bholahat', 24.94, 88.225],
      ['Chapainawabganj Sadar', 24.597, 88.278],
      ['Gomastapur', 24.783, 88.317],
      'Nachole',
      ['Shibganj', 24.683, 88.15],
    ],
  },
  {
    division: 'Rajshahi',
    name: 'Joypurhat',
    lat: 25.0968,
    lon: 89.0227,
    upazilas: [
      'Akkelpur',
      ['Joypurhat Sadar', 25.097, 89.023],
      'Kalai',
      'Khetlal',
      ['Panchbibi', 25.188, 89.024],
    ],
  },
  {
    division: 'Rajshahi',
    name: 'Naogaon',
    lat: 24.7936,
    lon: 88.9318,
    upazilas: [
      'Atrai',
      'Badalgachhi',
      ['Dhamoirhat', 25.134, 88.85],
      'Manda',
      'Mahadebpur',
      ['Naogaon Sadar', 24.794, 88.932],
      'Niamatpur',
      ['Patnitala', 25.05, 88.75],
      ['Porsha', 25.025, 88.49],
      'Raninagar',
      ['Sapahar', 25.125, 88.583],
    ],
  },
  {
    division: 'Rajshahi',
    name: 'Natore',
    lat: 24.4206,
    lon: 89.0003,
    upazilas: [
      'Bagatipara',
      ['Baraigram', 24.303, 89.17],
      ['Gurudaspur', 24.367, 89.25],
      'Lalpur',
      'Naldanga',
      ['Natore Sadar', 24.421, 89.0],
      ['Singra', 24.5, 89.145],
    ],
  },
  {
    division: 'Rajshahi',
    name: 'Pabna',
    lat: 24.0064,
    lon: 89.2372,
    upazilas: [
      'Atgharia',
      ['Bera', 24.075, 89.625],
      'Bhangura',
      'Chatmohar',
      'Faridpur',
      ['Ishwardi', 24.133, 89.05],
      ['Pabna Sadar', 24.006, 89.237],
      'Santhia',
      'Sujanagar',
    ],
  },
  {
    division: 'Rajshahi',
    name: 'Rajshahi',
    lat: 24.3745,
    lon: 88.6042,
    upazilas: [
      ['Bagha', 24.192, 88.833],
      'Bagmara',
      'Charghat',
      'Durgapur',
      ['Godagari', 24.467, 88.33],
      'Mohanpur',
      ['Paba', 24.442, 88.625],
      'Puthia',
      ['Tanore', 24.599, 88.583],
    ],
  },
  {
    division: 'Rajshahi',
    name: 'Sirajganj',
    lat: 24.4534,
    lon: 89.7007,
    upazilas: [
      'Belkuchi',
      'Chauhali',
      'Kamarkhanda',
      ['Kazipur', 24.642, 89.65],
      'Raiganj',
      ['Shahjadpur', 24.175, 89.588],
      ['Sirajganj Sadar', 24.453, 89.701],
      ['Tarash', 24.433, 89.367],
      ['Ullahpara', 24.317, 89.567],
    ],
  },

  // ================= KHULNA DIVISION (10 Districts) =================
  {
    division: 'Khulna',
    name: 'Bagerhat',
    lat: 22.6516,
    lon: 89.7859,
    upazilas: [
      ['Bagerhat Sadar', 22.652, 89.786],
      'Chitalmari',
      'Fakirhat',
      'Kachua',
      'Mollahat',
      ['Mongla', 22.467, 89.6],
      'Morrelganj',
      'Rampal',
      ['Sarankhola', 22.3, 89.792],
    ],
  },
  {
    division: 'Khulna',
    name: 'Chuadanga',
    lat: 23.6402,
    lon: 88.8418,
    upazilas: [
      ['Alamdanga', 23.758, 88.942],
      ['Chuadanga Sadar', 23.64, 88.842],
      'Damurhuda',
      ['Jibannagar', 23.417, 88.833],
    ],
  },
  {
    division: 'Khulna',
    name: 'Jashore',
    lat: 23.1634,
    lon: 89.2182,
    upazilas: [
      'Abhaynagar',
      'Bagherpara',
      'Chaugachha',
      ['Jashore Sadar', 23.163, 89.218],
      'Jhikargachha',
      ['Keshabpur', 22.908, 89.225],
      'Manirampur',
      ['Sharsha', 23.067, 88.908],
    ],
  },
  {
    division: 'Khulna',
    name: 'Jhenaidah',
    lat: 23.545,
    lon: 89.1726,
    upazilas: [
      'Harinakunda',
      ['Jhenaidah Sadar', 23.545, 89.173],
      'Kaliganj',
      ['Kotchandpur', 23.408, 89.017],
      'Maheshpur',
      ['Shailkupa', 23.688, 89.25],
    ],
  },
  {
    division: 'Khulna',
    name: 'Khulna',
    lat: 22.8456,
    lon: 89.5403,
    upazilas: [
      'Batiaghata',
      'Dacope',
      'Dighalia',
      ['Dumuria', 22.808, 89.425],
      ['Koyra', 22.342, 89.3],
      ['Paikgachha', 22.588, 89.333],
      'Phultala',
      'Rupsa',
      'Terokhada',
    ],
  },
  {
    division: 'Khulna',
    name: 'Kushtia',
    lat: 23.9013,
    lon: 89.1205,
    upazilas: [
      ['Bheramara', 24.025, 88.992],
      'Daulatpur',
      'Khoksa',
      ['Kumarkhali', 23.858, 89.242],
      ['Kushtia Sadar', 23.901, 89.121],
      'Mirpur',
    ],
  },
  {
    division: 'Khulna',
    name: 'Magura',
    lat: 23.4855,
    lon: 89.4198,
    upazilas: [
      ['Magura Sadar', 23.486, 89.42],
      'Mohammadpur',
      'Shalikha',
      'Sreepur',
    ],
  },
  {
    division: 'Khulna',
    name: 'Meherpur',
    lat: 23.7622,
    lon: 88.6318,
    upazilas: [
      ['Gangni', 23.833, 88.742],
      ['Meherpur Sadar', 23.762, 88.632],
      'Mujibnagar',
    ],
  },
  {
    division: 'Khulna',
    name: 'Narail',
    lat: 23.1725,
    lon: 89.5127,
    upazilas: [
      'Kalia',
      'Lohagara',
      ['Narail Sadar', 23.173, 89.513],
    ],
  },
  {
    division: 'Khulna',
    name: 'Satkhira',
    lat: 22.7185,
    lon: 89.0705,
    upazilas: [
      'Assasuni',
      'Debhata',
      ['Kalaroa', 22.875, 89.042],
      ['Kaliganj', 22.45, 89.042],
      ['Satkhira Sadar', 22.719, 89.071],
      ['Shyamnagar', 22.333, 89.108],
      'Tala',
    ],
  },

  // ================= BARISHAL DIVISION (6 Districts) =================
  {
    division: 'Barishal',
    name: 'Barguna',
    lat: 22.1506,
    lon: 90.1264,
    upazilas: [
      'Amtali',
      'Bamna',
      ['Barguna Sadar', 22.151, 90.126],
      'Betagi',
      ['Patharghata', 22.042, 89.967],
      'Taltali',
    ],
  },
  {
    division: 'Barishal',
    name: 'Barishal',
    lat: 22.701,
    lon: 90.3535,
    upazilas: [
      ['Agailjhara', 22.967, 90.15],
      'Babuganj',
      'Bakerganj',
      'Banaripara',
      ['Barishal Sadar', 22.701, 90.354],
      ['Gaurnadi', 22.967, 90.225],
      'Hizla',
      ['Mehendiganj', 22.817, 90.525],
      'Muladi',
      'Wazirpur',
    ],
  },
  {
    division: 'Barishal',
    name: 'Bhola',
    lat: 22.6859,
    lon: 90.6482,
    upazilas: [
      ['Bhola Sadar', 22.686, 90.648],
      'Burhanuddin',
      ['Char Fasson', 22.183, 90.758],
      'Daulatkhan',
      'Lalmohan',
      ['Manpura', 22.292, 90.967],
      'Tazumuddin',
    ],
  },
  {
    division: 'Barishal',
    name: 'Jhalokati',
    lat: 22.6406,
    lon: 90.1987,
    upazilas: [
      ['Jhalokati Sadar', 22.641, 90.199],
      'Kathalia',
      'Nalchity',
      'Rajapur',
    ],
  },
  {
    division: 'Barishal',
    name: 'Patuakhali',
    lat: 22.3596,
    lon: 90.3299,
    upazilas: [
      'Bauphal',
      'Dashmina',
      'Dumki',
      'Galachipa',
      ['Kalapara', 21.983, 90.233],
      'Mirzaganj',
      ['Patuakhali Sadar', 22.36, 90.33],
      'Rangabali',
    ],
  },
  {
    division: 'Barishal',
    name: 'Pirojpur',
    lat: 22.5841,
    lon: 89.972,
    upazilas: [
      'Bhandaria',
      'Indurkani',
      'Kawkhali',
      ['Mathbaria', 22.283, 89.958],
      'Nazirpur',
      'Nesarabad (Swarupkati)',
      ['Pirojpur Sadar', 22.584, 89.972],
    ],
  },

  // ================= SYLHET DIVISION (4 Districts) =================
  {
    division: 'Sylhet',
    name: 'Habiganj',
    lat: 24.374,
    lon: 91.4155,
    upazilas: [
      'Ajmiriganj',
      'Bahubal',
      'Baniachong',
      ['Chunarughat', 24.208, 91.517],
      ['Habiganj Sadar', 24.374, 91.416],
      'Lakhai',
      ['Madhabpur', 24.092, 91.292],
      'Nabiganj',
      'Shayestaganj',
    ],
  },
  {
    division: 'Sylhet',
    name: 'Moulvibazar',
    lat: 24.4829,
    lon: 91.7774,
    upazilas: [
      ['Barlekha', 24.7, 92.183],
      'Juri',
      'Kamalganj',
      ['Kulaura', 24.517, 92.033],
      ['Moulvibazar Sadar', 24.483, 91.777],
      'Rajnagar',
      ['Sreemangal', 24.308, 91.733],
    ],
  },
  {
    division: 'Sylhet',
    name: 'Sunamganj',
    lat: 25.0658,
    lon: 91.395,
    upazilas: [
      'Bishwamvarpur',
      ['Chhatak', 25.038, 91.675],
      'Derai',
      'Dharmapasha',
      'Dowarabazar',
      'Jagannathpur',
      'Jamalganj',
      'Madhyanagar',
      'Shalla',
      'Shantiganj',
      ['Sunamganj Sadar', 25.066, 91.395],
      ['Tahirpur', 25.083, 91.175],
    ],
  },
  {
    division: 'Sylhet',
    name: 'Sylhet',
    lat: 24.8949,
    lon: 91.8687,
    upazilas: [
      'Balaganj',
      ['Beanibazar', 24.825, 92.158],
      'Bishwanath',
      ['Companiganj', 25.075, 91.758],
      'Dakshin Surma',
      'Fenchuganj',
      'Golapganj',
      'Gowainghat',
      ['Jaintiapur', 25.133, 92.125],
      'Kanaighat',
      'Osmani Nagar',
      ['Sylhet Sadar', 24.895, 91.869],
      ['Zakiganj', 24.875, 92.367],
    ],
  },

  // ================= RANGPUR DIVISION (8 Districts) =================
  {
    division: 'Rangpur',
    name: 'Dinajpur',
    lat: 25.6217,
    lon: 88.6355,
    upazilas: [
      ['Birampur', 25.383, 88.983],
      ['Birganj', 25.85, 88.65],
      'Biral',
      'Bochaganj',
      'Chirirbandar',
      ['Dinajpur Sadar', 25.622, 88.636],
      'Fulbari',
      'Ghoraghat',
      'Hakimpur',
      'Kaharole',
      'Khansama',
      'Nawabganj',
      ['Parbatipur', 25.667, 88.917],
    ],
  },
  {
    division: 'Rangpur',
    name: 'Gaibandha',
    lat: 25.3288,
    lon: 89.5281,
    upazilas: [
      'Fulchhari',
      ['Gaibandha Sadar', 25.329, 89.528],
      ['Gobindaganj', 25.133, 89.392],
      'Palashbari',
      'Sadullapur',
      'Saghata',
      ['Sundarganj', 25.55, 89.517],
    ],
  },
  {
    division: 'Rangpur',
    name: 'Kurigram',
    lat: 25.8054,
    lon: 89.6362,
    upazilas: [
      'Bhurungamari',
      ['Char Rajibpur', 25.417, 89.7],
      'Chilmari',
      ['Kurigram Sadar', 25.805, 89.636],
      ['Nageshwari', 25.967, 89.7],
      'Phulbari',
      ['Rajarhat', 25.801, 89.55],
      'Raomari',
      'Ulipur',
    ],
  },
  {
    division: 'Rangpur',
    name: 'Lalmonirhat',
    lat: 25.9923,
    lon: 89.2847,
    upazilas: [
      'Aditmari',
      ['Hatibandha', 26.117, 89.133],
      'Kaliganj',
      ['Lalmonirhat Sadar', 25.992, 89.285],
      ['Patgram', 26.35, 89.017],
    ],
  },
  {
    division: 'Rangpur',
    name: 'Nilphamari',
    lat: 25.9318,
    lon: 88.856,
    upazilas: [
      ['Dimla', 26.128, 88.933],
      ['Domar', 26.083, 88.833],
      'Jaldhaka',
      'Kishoreganj',
      ['Nilphamari Sadar', 25.932, 88.856],
      ['Saidpur', 25.778, 88.892],
    ],
  },
  {
    division: 'Rangpur',
    name: 'Panchagarh',
    lat: 26.3411,
    lon: 88.5542,
    upazilas: [
      'Atwari',
      ['Boda', 26.208, 88.558],
      ['Debiganj', 26.117, 88.758],
      ['Panchagarh Sadar', 26.341, 88.554],
      ['Tetulia', 26.492, 88.342],
    ],
  },
  {
    division: 'Rangpur',
    name: 'Rangpur',
    lat: 25.7439,
    lon: 89.2752,
    upazilas: [
      ['Badarganj', 25.675, 89.05],
      'Gangachhara',
      'Kaunia',
      'Mithapukur',
      ['Pirgachha', 25.667, 89.383],
      ['Pirganj', 25.417, 89.317],
      ['Rangpur Sadar', 25.744, 89.275],
      'Taraganj',
    ],
  },
  {
    division: 'Rangpur',
    name: 'Thakurgaon',
    lat: 26.0337,
    lon: 88.4617,
    upazilas: [
      ['Baliadangi', 26.1, 88.267],
      'Haripur',
      ['Pirganj', 25.858, 88.367],
      ['Ranisankail', 25.883, 88.25],
      ['Thakurgaon Sadar', 26.034, 88.462],
    ],
  },

  // ================= MYMENSINGH DIVISION (4 Districts) =================
  {
    division: 'Mymensingh',
    name: 'Jamalpur',
    lat: 24.9375,
    lon: 89.9378,
    upazilas: [
      'Baksiganj',
      ['Dewanganj', 25.15, 89.767],
      'Islampur',
      ['Jamalpur Sadar', 24.938, 89.938],
      'Madarganj',
      'Melandaha',
      ['Sarishabari', 24.75, 89.833],
    ],
  },
  {
    division: 'Mymensingh',
    name: 'Mymensingh',
    lat: 24.7471,
    lon: 90.4203,
    upazilas: [
      ['Bhaluka', 24.375, 90.375],
      'Dhobaura',
      'Fulbaria',
      'Gafargaon',
      'Gauripur',
      ['Haluaghat', 25.125, 90.35],
      'Ishwarganj',
      ['Muktagachha', 24.758, 90.258],
      ['Mymensingh Sadar', 24.747, 90.42],
      'Nandail',
      'Phulpur',
      'Tarakanda',
      'Trishal',
    ],
  },
  {
    division: 'Mymensingh',
    name: 'Netrokona',
    lat: 24.871,
    lon: 90.7279,
    upazilas: [
      'Atpara',
      'Barhatta',
      ['Durgapur', 25.125, 90.675],
      'Kalmakanda',
      'Kendua',
      'Khaliajuri',
      'Madan',
      ['Mohanganj', 24.867, 90.967],
      ['Netrokona Sadar', 24.871, 90.728],
      'Purbadhala',
    ],
  },
  {
    division: 'Mymensingh',
    name: 'Sherpur',
    lat: 25.0205,
    lon: 90.0153,
    upazilas: [
      'Jhenaigati',
      'Nakla',
      ['Nalitabari', 25.083, 90.192],
      ['Sherpur Sadar', 25.021, 90.015],
      'Sreebardi',
    ],
  },
];

export const BANGLADESH_DISTRICTS: DistrictLocation[] = RAW_DISTRICTS.map((d) => ({
  name: d.name,
  division: d.division,
  lat: d.lat,
  lon: d.lon,
  upazilas: d.upazilas.map((u) => {
    if (typeof u === 'string') {
      return {
        name: u,
        district: d.name,
        division: d.division,
        lat: d.lat,
        lon: d.lon,
        isExactCoord: false,
      };
    }
    return {
      name: u[0],
      district: d.name,
      division: d.division,
      lat: u[1],
      lon: u[2],
      isExactCoord: true,
    };
  }),
}));

export function getDistrictsByDivision(division?: string | null): DistrictLocation[] {
  if (!division || !division.trim()) return BANGLADESH_DISTRICTS;
  const q = division.trim().toLowerCase();
  return BANGLADESH_DISTRICTS.filter((d) => d.division.toLowerCase() === q);
}

export function findDistrictEntry(districtName?: string | null): DistrictLocation | null {
  if (!districtName || !districtName.trim()) return null;
  const q = districtName.trim().toLowerCase();
  return (
    BANGLADESH_DISTRICTS.find((d) => d.name.toLowerCase() === q) ||
    BANGLADESH_DISTRICTS.find((d) => d.name.toLowerCase().includes(q) || q.includes(d.name.toLowerCase())) ||
    null
  );
}

export function getUpazilasByDistrict(districtName?: string | null): UpazilaLocation[] {
  const entry = findDistrictEntry(districtName);
  return entry ? entry.upazilas : [];
}

export function resolveLocationCoordinates(
  upazila?: string | null,
  district?: string | null,
  division?: string | null
): {
  lat: number | null;
  lon: number | null;
  division: BangladeshDivision | null;
  district: string | null;
  upazila: string | null;
  basis: 'UPAZILA_COORDS' | 'DISTRICT_CENTROID' | 'NONE';
} {
  const distEntry = findDistrictEntry(district);
  if (distEntry) {
    if (upazila && upazila.trim()) {
      const uq = upazila.trim().toLowerCase();
      const upz =
        distEntry.upazilas.find((u) => u.name.toLowerCase() === uq) ||
        distEntry.upazilas.find((u) => u.name.toLowerCase().includes(uq) || uq.includes(u.name.toLowerCase()));
      if (upz) {
        return {
          lat: upz.lat,
          lon: upz.lon,
          division: distEntry.division,
          district: distEntry.name,
          upazila: upz.name,
          basis: upz.isExactCoord ? 'UPAZILA_COORDS' : 'DISTRICT_CENTROID',
        };
      }
      return {
        lat: distEntry.lat,
        lon: distEntry.lon,
        division: distEntry.division,
        district: distEntry.name,
        upazila: upazila.trim(),
        basis: 'DISTRICT_CENTROID',
      };
    }
    return {
      lat: distEntry.lat,
      lon: distEntry.lon,
      division: distEntry.division,
      district: distEntry.name,
      upazila: null,
      basis: 'DISTRICT_CENTROID',
    };
  }

  // Fallback: try matching by upazila across all districts if district wasn't recognized
  if (upazila && upazila.trim()) {
    const uq = upazila.trim().toLowerCase();
    for (const d of BANGLADESH_DISTRICTS) {
      if (division && d.division.toLowerCase() !== division.trim().toLowerCase()) continue;
      const found = d.upazilas.find((u) => u.name.toLowerCase() === uq);
      if (found) {
        return {
          lat: found.lat,
          lon: found.lon,
          division: d.division,
          district: d.name,
          upazila: found.name,
          basis: found.isExactCoord ? 'UPAZILA_COORDS' : 'DISTRICT_CENTROID',
        };
      }
    }
  }

  return {
    lat: null,
    lon: null,
    division: null,
    district: null,
    upazila: null,
    basis: 'NONE',
  };
}
