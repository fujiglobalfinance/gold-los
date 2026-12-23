import { toISODate } from "@/lib/format";
import type { OrnamentDraft } from "@/lib/gold";

export type KycDraft = {
  clientId: string;
  documentType: string;
  documentNumber: string;
  documentName: string;
  filePath: string | null;
};

export type ChargeDraft = {
  chargeMasterId: string | null;
  name: string;
  chargeType: "percentage" | "flat";
  value: number;
  deductAtDisbursement: boolean;
  selected: boolean;
};

export type WizardState = {
  ornaments: OrnamentDraft[];
  assetPhotos: { filePath: string; caption: string }[];
  customer: {
    firstName: string;
    middleName: string;
    lastName: string;
    fatherName: string;
    motherName: string;
    spouseName: string;
    dateOfBirth: string;
    gender: "male" | "female" | "other";
    maritalStatus: "single" | "married";
    education: string;
    occupationType: string;
    purposeOfLoan: string;
    purposeOther: string;
    mobile: string;
    photoPath: string | null;
  };
  address: {
    line1: string;
    city: string;
    district: string;
    state: string;
    pincode: string;
  };
  nominee: {
    name: string;
    relation: string;
    mobile: string;
    address: string;
  };
  kyc: KycDraft[];
  loan: {
    loanIdSerial: string;
    loanDate: string;
    packetNumber: string;
    branchId: string | null;
    caseType: "fresh" | "bt" | "bt_topup" | "topup" | "renewal";
    previousLoanId?: string | null;
    previousLoanClosureAmount?: number;
    previousLoanOutstandingPrincipal?: number;
    previousLoanInterestDue?: number;
    previousLoanPenalty?: number;
    goldOwnership: "Ancestral" | "Gifted" | "Self-Purchased";
    loanAmount: number;
    tenureMonths: number;
    roi: number;
    interestFrequency: "monthly" | "quarterly" | "semi_annually" | "annually";
    disbursalMode: "cash" | "neft" | "rtgs" | "imps";
    remarks: string;
  };

  bank: {
    bankId: string | null;
    bankName: string;
    ifscCode: string;
    branchName: string;
    accountNumber: string;
    accountHolderName: string;
  };
  charges: ChargeDraft[];
};

export function emptyOrnament(ratePerGram: number): OrnamentDraft {
  return {
    clientId: crypto.randomUUID(),
    itemName: "",
    otherOrnamentName: "",
    carat: 22,
    quantity: 1,
    ratePerGram,
    grossWeight: 0,
    stoneWeight: 0,
  };
}

export function initialWizardState(ratePerGram: number): WizardState {
  return {
    ornaments: [emptyOrnament(ratePerGram)],
    assetPhotos: [],
    customer: {
      firstName: "",
      middleName: "",
      lastName: "",
      fatherName: "",
      motherName: "",
      spouseName: "",
      dateOfBirth: "",
      gender: "male",
      maritalStatus: "single",
      education: "",
      occupationType: "",
      purposeOfLoan: "",
      purposeOther: "",
      mobile: "",
      photoPath: null,
    },
    address: {
      line1: "",
      city: "",
      district: "",
      state: "Rajasthan",
      pincode: "",
    },
    nominee: {
      name: "",
      relation: "Spouse",
      mobile: "",
      address: "",
    },
    kyc: [],
    loan: {
      loanIdSerial: "",
      loanDate: toISODate(new Date()),
      packetNumber: "",
      branchId: null,
      caseType: "fresh",
      previousLoanId: null,
      previousLoanClosureAmount: 0,
      previousLoanOutstandingPrincipal: 0,
      previousLoanInterestDue: 0,
      previousLoanPenalty: 0,
      goldOwnership: "Self-Purchased",
      loanAmount: 0,
      tenureMonths: 12,
      roi: 18,
      interestFrequency: "monthly",
      disbursalMode: "neft",
      remarks: "",
    },

    bank: {
      bankId: null,
      bankName: "",
      ifscCode: "",
      branchName: "",
      accountNumber: "",
      accountHolderName: "",
    },
    charges: [],
  };
}
