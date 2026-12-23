export const APP_NAME = "Fuji Gold LOS";
export const COMPANY_NAME = "Fuji Global Finance";
export const APP_VERSION = "1.0";

export const CARAT_OPTIONS = [24, 23, 22, 21, 20, 18, 16, 14, 10] as const;

export const ORNAMENT_ITEMS = [
  "Necklace",
  "Chain",
  "Mangal Sutra",
  "Ring",
  "Studs",
  "Bangles",
  "Bracelet",
  "Kada",
  "Locket",
  "Chain with Locket",
  "Ear Ring",
  "Ear Chain",
  "Bali",
  "Nath",
  "Tikka",
  "Rakhadi",
  "Ponchi / Punchi",
  "Aad",
  "Kanthi",
  "Bajubandh",
  "Mandliya",
  "Ramnami",
  "Moti Item",
  "Broken Ornament",
  "Other Ornament",
] as const;

export const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
] as const;

export const MARITAL_OPTIONS = [
  { value: "single", label: "Single" },
  { value: "married", label: "Married" },
] as const;

export const EDUCATION_OPTIONS = [
  "Below 10th",
  "10th Pass",
  "Graduate",
  "Post Graduate",
  "Others",
] as const;

export const OCCUPATION_OPTIONS = [
  "Salaried",
  "Self Employed",
  "Housewife",
  "Student",
  "Others",
] as const;

export const PURPOSE_OPTIONS = [
  "Agriculture",
  "Home Purchase",
  "Home Renovation",
  "Vehicle Purchase",
  "Business",
  "Business Expansion",
  "Education",
  "Medical Expenses",
  "Marriage",
  "Travel",
  "Personal / Consumption",
  "Loan to Informal Sector",
  "Others",
] as const;

export const CASE_TYPE_OPTIONS = [
  { value: "fresh", label: "Fresh Loan" },
  { value: "bt", label: "BT Loan" },
  { value: "bt_topup", label: "BT + TopUp Loan" },
  { value: "topup", label: "Topup Loan" },
] as const;

export const INTEREST_FREQUENCY_OPTIONS = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "semi_annually", label: "Semi-Annually" },
  { value: "annually", label: "Annually" },
] as const;

export const DISBURSAL_MODE_OPTIONS = [
  { value: "cash", label: "Cash" },
  { value: "neft", label: "NEFT" },
  { value: "rtgs", label: "RTGS" },
  { value: "imps", label: "IMPS" },
] as const;

export const KYC_DOCUMENT_TYPES = [
  "Aadhaar Card",
  "PAN Card",
  "Voter ID",
  "Driving Licence",
  "Passport",
  "Utility Bill",
  "Other",
] as const;

export const LOAN_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  submitted: "Approval Pending",
  under_review: "Approval Pending",
  approved: "Approved",
  rejected: "Rejected",
  disbursed: "Disbursed",
  active: "Active",
  closed: "Closed",
  foreclosed: "Foreclosed",
};

export const ROLE_LABELS: Record<string, string> = {
  gold_loan_sales_person: "Gold Loan Sales Person",
  gold_loan_credit_manager: "Gold Loan Credit Manager",
  accountant: "Accountant",
  super_user: "Super User",
};

export const TENURE_TOOLTIP =
  "Gold loans are normally provided for up to 12 months and may require renewal thereafter, subject to company policy.";

/** GST applied on fee-type charges. */
export const GST_PERCENT = 18;

/** States and union territories, for the customer address. */
export const INDIAN_STATES = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;

/**
 * Districts for the states Fuji lends in. States not listed here fall back to a
 * free-text district field.
 */
export const DISTRICTS_BY_STATE: Record<string, string[]> = {
  Rajasthan: [
    "Ajmer",
    "Alwar",
    "Banswara",
    "Baran",
    "Barmer",
    "Bharatpur",
    "Bhilwara",
    "Bikaner",
    "Bundi",
    "Chittorgarh",
    "Churu",
    "Dausa",
    "Dholpur",
    "Dungarpur",
    "Hanumangarh",
    "Jaipur",
    "Jaisalmer",
    "Jalore",
    "Jhalawar",
    "Jhunjhunu",
    "Jodhpur",
    "Karauli",
    "Kota",
    "Nagaur",
    "Pali",
    "Pratapgarh",
    "Rajsamand",
    "Sawai Madhopur",
    "Sikar",
    "Sirohi",
    "Sri Ganganagar",
    "Tonk",
    "Udaipur",
  ],
  Gujarat: [
    "Ahmedabad",
    "Amreli",
    "Anand",
    "Banaskantha",
    "Bharuch",
    "Bhavnagar",
    "Gandhinagar",
    "Jamnagar",
    "Junagadh",
    "Kutch",
    "Mehsana",
    "Rajkot",
    "Sabarkantha",
    "Surat",
    "Vadodara",
    "Valsad",
  ],
  "Madhya Pradesh": [
    "Bhopal",
    "Dewas",
    "Gwalior",
    "Indore",
    "Jabalpur",
    "Mandsaur",
    "Neemuch",
    "Ratlam",
    "Sagar",
    "Ujjain",
  ],
  Maharashtra: [
    "Ahmednagar",
    "Aurangabad",
    "Kolhapur",
    "Mumbai",
    "Nagpur",
    "Nashik",
    "Pune",
    "Solapur",
    "Thane",
  ],
  Delhi: ["Central Delhi", "East Delhi", "New Delhi", "North Delhi", "South Delhi", "West Delhi"],
};

/** Default branch shown on a fresh application. */
export const DEFAULT_BRANCH_HINT = "Bhilwara";

/** Loan number prefix. The editable part is the running serial after it. */
export const LOAN_ID_PREFIX = "FG0GL";

export const NOMINEE_RELATION_OPTIONS = [
  "Spouse",
  "Son",
  "Daughter",
  "Father",
  "Mother",
  "Grandfather",
  "Grandmother",
  "Brother",
  "Sister",
  "Grandson",
  "Granddaughter",
  "Uncle",
  "Aunty",
] as const;

export const GOLD_OWNERSHIP_OPTIONS = ["Ancestral", "Gifted", "Self-Purchased"] as const;
