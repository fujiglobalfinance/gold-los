import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  PlusCircle,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AccessGuard } from "@/components/app/access-guard";
import { StepBankCharges } from "@/components/loan-wizard/step-bank-charges";
import { StepCustomer } from "@/components/loan-wizard/step-customer";
import { StepGoldAssets } from "@/components/loan-wizard/step-gold-assets";
import { StepKyc } from "@/components/loan-wizard/step-kyc";
import { StepReview } from "@/components/loan-wizard/step-review";
import { StepTerms } from "@/components/loan-wizard/step-terms";
import {
  emptyOrnament,
  initialWizardState,
  type WizardState,
} from "@/components/loan-wizard/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { GST_PERCENT, LOAN_ID_PREFIX } from "@/lib/constants";
import { toISODate } from "@/lib/format";
import { goldTotals, withGstCharges } from "@/lib/gold";
import { createLoanApplication, getLoan, nextLoanNumbers } from "@/lib/loans.functions";
import { getWizardMasters } from "@/lib/masters.functions";
import { listActiveLoansForTransfer, type ActiveTransferLoan } from "@/lib/servicing.functions";

export const Route = createFileRoute("/_authenticated/loans/new")({
  validateSearch: (search: Record<string, unknown>) => {
    const rawType = search["type"];
    const type =
      rawType === "fresh" || rawType === "topup" || rawType === "renewal"
        ? (rawType as "fresh" | "topup" | "renewal")
        : undefined;
    return {
      draftId: typeof search["draftId"] === "string" ? (search["draftId"] as string) : undefined,
      type,
    };
  },
  head: () => ({
    meta: [
      { title: "Create New Loan | Fuji Gold LOS" },
      {
        name: "description",
        content:
          "Create a new gold loan application: gold asset appraisal, customer KYC, loan terms, charges and disbursement details.",
      },
      { property: "og:title", content: "Create New Loan | Fuji Gold LOS" },
      {
        property: "og:description",
        content: "Appraise pledged gold and originate a new gold loan application.",
      },
    ],
  }),
  component: () => (
    <AccessGuard permission="loan.create">
      <NewLoanPage />
    </AccessGuard>
  ),
});

const STEPS = [
  "Gold Asset Details",
  "Customer Details",
  "KYC Documents",
  "Loan Terms",
  "Charges & Bank",
  "Review & Submit",
] as const;

const isRenewalCharge = (name: string) => /renewal/i.test(name);

function buildChargesForCaseType(
  caseType: WizardState["loan"]["caseType"],
  chargeMasters: Array<{ id: string; name: string }>,
  defaultProcessingFee: number,
  defaultRenewalFee: number,
) {
  const base = [
    {
      chargeMasterId: chargeMasters.find((c) => /processing/i.test(c.name))?.id ?? null,
      name: "Processing Fees",
      chargeType: "percentage" as const,
      value: defaultProcessingFee,
      deductAtDisbursement: true,
      selected: true,
    },
  ];
  if (caseType !== "fresh") {
    base.push({
      chargeMasterId: chargeMasters.find((c) => isRenewalCharge(c.name))?.id ?? null,
      name: "Renewal Charges",
      chargeType: "percentage" as const,
      value: defaultRenewalFee,
      deductAtDisbursement: true,
      selected: true,
    });
  }
  return base;
}

function NewLoanPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const draftId = search.draftId;
  const requestedType = search.type;

  const fetchMasters = useServerFn(getWizardMasters);
  const fetchNumbers = useServerFn(nextLoanNumbers);
  const fetchLoan = useServerFn(getLoan);
  const submitLoan = useServerFn(createLoanApplication);

  const mastersQuery = useQuery({
    queryKey: ["wizard-masters"],
    queryFn: () => fetchMasters(),
  });
  const numbersQuery = useQuery({
    queryKey: ["next-loan-numbers"],
    queryFn: () => fetchNumbers(),
    staleTime: 0,
    enabled: !draftId,
  });
  const draftQuery = useQuery({
    queryKey: ["loan-draft", draftId],
    queryFn: () => fetchLoan({ data: { loanId: draftId! } }),
    enabled: !!draftId,
  });

  const [step, setStep] = useState(0);
  const [state, setState] = useState<WizardState>(() => initialWizardState(0));
  const [hydrated, setHydrated] = useState(false);
  const [loanTypeConfirmed, setLoanTypeConfirmed] = useState(Boolean(draftId));
  const [typeSelectionOpen, setTypeSelectionOpen] = useState(!draftId);
  const [selectingActiveLoanType, setSelectingActiveLoanType] = useState<
    "topup" | "renewal" | null
  >(null);
  const [activeLoanSearch, setActiveLoanSearch] = useState("");

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  const fetchActiveLoans = useServerFn(listActiveLoansForTransfer);
  const activeLoansQuery = useQuery({
    queryKey: ["active-loans-transfer"],
    queryFn: () => fetchActiveLoans(),
    enabled: selectingActiveLoanType !== null,
  });

  const masters = mastersQuery.data;
  const numbers = numbersQuery.data;
  const DRAFT_STORAGE_KEY = "fuji_loan_wizard_draft_v1";

  // The in-house "Rate per gram" set in Settings drives appraisal; when it has
  // not been set we fall back to the 22K market rate.
  const configuredRatePerGram = Number(masters?.settings?.["appraisal_rate_per_gram"] ?? NaN);
  const ratePerGram =
    Number.isFinite(configuredRatePerGram) && configuredRatePerGram > 0
      ? configuredRatePerGram
      : (masters?.goldRate ?? 0);
  const marketGoldRate = masters?.goldRate ?? 0;

  const maxLtv = Number(masters?.settings?.["max_ltv_percent"] ?? 75) || 75;
  const gstPercent = Number(masters?.settings?.["gst_percent"] ?? GST_PERCENT) || GST_PERCENT;
  const rawProcFee = Number(masters?.settings?.["processing_fee_percent"]);
  const defaultProcessingFee = Number.isFinite(rawProcFee) ? rawProcFee : 0.5;
  const rawRenewalFee = Number(masters?.settings?.["renewal_fee_percent"]);
  const defaultRenewalFee = Number.isFinite(rawRenewalFee) ? rawRenewalFee : 0.25;

  useEffect(() => {
    if (!masters || hydrated) return;

    // Case 1: Editing a saved draft from the database
    if (draftId) {
      if (draftQuery.isLoading) return;
      const dLoan = draftQuery.data?.loan as Record<string, unknown> | null;
      if (!dLoan) return;

      const cust = dLoan["customers"] as Record<string, unknown> | null;
      const addr = dLoan["customer_address"] as Record<string, unknown> | null;
      const assets = (dLoan["loan_assets"] ?? []) as Array<Record<string, unknown>>;
      const photos = (dLoan["loan_asset_photos"] ?? []) as Array<Record<string, unknown>>;
      const kyc = (dLoan["customer_kyc"] ?? []) as Array<Record<string, unknown>>;
      const bank = dLoan["loan_bank_details"] as Record<string, unknown> | null;
      const charges = (dLoan["loan_charges"] ?? []) as Array<Record<string, unknown>>;

      const serialPart = String(dLoan["loan_id"]).replace(LOAN_ID_PREFIX, "");

      setState({
        ornaments: assets.length
          ? assets.map((a) => ({
              clientId: (a["id"] as string) || crypto.randomUUID(),
              itemName: (a["item_name"] as string) || "",
              otherOrnamentName: (a["other_ornament_name"] as string) || "",
              carat: Number(a["carat"]) || 22,
              quantity: Number(a["quantity"]) || 1,
              ratePerGram: Number(a["rate_per_gram"]) || ratePerGram,
              grossWeight: Number(a["gross_weight"]) || 0,
              stoneWeight: Number(a["stone_weight"]) || 0,
            }))
          : [emptyOrnament(ratePerGram)],
        assetPhotos: photos.map((p) => ({
          filePath: (p["file_path"] as string) || "",
          caption: (p["caption"] as string) || "",
        })),
        customer: {
          firstName: (cust?.["first_name"] as string) ?? "",
          middleName: (cust?.["middle_name"] as string) ?? "",
          lastName: (cust?.["last_name"] as string) ?? "",
          fatherName: (cust?.["father_name"] as string) ?? "",
          motherName: (cust?.["mother_name"] as string) ?? "",
          spouseName: (cust?.["spouse_name"] as string) ?? "",
          dateOfBirth: (cust?.["date_of_birth"] as string) ?? "",
          gender: (cust?.["gender"] as "male" | "female" | "other") || "male",
          maritalStatus: (cust?.["marital_status"] as "single" | "married") || "single",
          education: (cust?.["education"] as string) ?? "",
          occupationType: (cust?.["occupation_type"] as string) ?? "",
          purposeOfLoan: (cust?.["purpose_of_loan"] as string) ?? "",
          purposeOther: (cust?.["purpose_other"] as string) ?? "",
          mobile: (cust?.["mobile"] as string) ?? "",
          photoPath: (cust?.["photo_path"] as string) ?? null,
        },
        address: {
          line1: (addr?.["line1"] as string) ?? "",
          city: (addr?.["city"] as string) ?? "",
          district: (addr?.["district"] as string) ?? "",
          state: (addr?.["state"] as string) ?? "Rajasthan",
          pincode: (addr?.["pincode"] as string) ?? "",
        },
        nominee: {
          name: (cust?.["nominee_name"] as string) ?? ((dLoan["nominee_name"] as string) || ""),
          relation:
            (cust?.["nominee_relation"] as string) ?? ((dLoan["nominee_relation"] as string) || ""),
          mobile:
            (cust?.["nominee_mobile"] as string) ?? ((dLoan["nominee_mobile"] as string) || ""),
          address:
            (cust?.["nominee_address"] as string) ?? ((dLoan["nominee_address"] as string) || ""),
        },
        kyc: kyc.map((k) => ({
          clientId: (k["id"] as string) || crypto.randomUUID(),
          documentType: (k["document_type"] as string) || "",
          documentNumber: (k["document_number"] as string) || "",
          documentName: (k["document_name"] as string) || "",
          filePath: (k["file_path"] as string) || null,
        })),
        loan: {
          loanIdSerial: serialPart,
          loanDate: (dLoan["loan_date"] as string) || toISODate(new Date()),
          packetNumber: String(dLoan["packet_number"] ?? ""),
          branchId: (dLoan["branch_id"] as string) ?? null,
          caseType: (dLoan["case_type"] as "fresh" | "bt" | "bt_topup" | "topup") ?? "fresh",
          goldOwnership:
            (dLoan["gold_ownership"] as "Ancestral" | "Gifted" | "Self-Purchased") ??
            "Self-Purchased",
          loanAmount: Number(dLoan["loan_amount"]) || 0,
          tenureMonths: Number(dLoan["tenure_months"]) || 12,
          roi: Number(dLoan["roi"]) || 12,
          interestFrequency:
            (dLoan["interest_frequency"] as
              "monthly" | "quarterly" | "semi_annually" | "annually") ?? "monthly",
          disbursalMode: (dLoan["disbursal_mode"] as "cash" | "neft" | "rtgs" | "imps") ?? "imps",
          remarks: (dLoan["remarks"] as string) ?? "",
        },
        bank: {
          bankId: (bank?.["bank_id"] as string) ?? null,
          bankName: (bank?.["bank_name"] as string) ?? "",
          ifscCode: (bank?.["ifsc_code"] as string) ?? "",
          branchName: (bank?.["branch_name"] as string) ?? "",
          accountNumber: (bank?.["account_number"] as string) ?? "",
          accountHolderName: (bank?.["account_holder_name"] as string) ?? "",
        },
        charges: (masters.charges ?? [])
          .filter((m) => {
            const ct = (dLoan["case_type"] as string) ?? "fresh";
            const existing = charges.find(
              (c) => c["charge_master_id"] === m.id || c["name"] === m.name,
            );
            return ct !== "fresh" || !isRenewalCharge(m.name) || !!existing;
          })
          .map((m) => {
            const existing = charges.find(
              (c) => c["charge_master_id"] === m.id || c["name"] === m.name,
            );
            return {
              chargeMasterId: m.id,
              name: m.name,
              chargeType: m.charge_type,
              value: Number(existing?.["value"] ?? m.value),
              deductAtDisbursement: m.deduct_at_disbursement,
              selected: !!existing,
            };
          }),
      });
      setHydrated(true);
      toast.info(`Editing saved draft: ${String(dLoan["loan_id"])}`);
      return;
    }

    // Case 2: Fresh loan creation
    if (!numbers) return;
    const branches = masters.branches ?? [];
    const defaultBranch =
      branches.find((branch) => /bhilwara/i.test(`${branch.name} ${branch.code}`)) ?? branches[0];

    // Check if an in-progress draft exists in localStorage
    try {
      const savedRaw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (parsed && typeof parsed === "object" && parsed.customer && parsed.ornaments) {
          const restoredCaseType = parsed.loan?.caseType ?? "fresh";
          const sanitizedCharges = Array.isArray(parsed.charges)
            ? restoredCaseType === "fresh"
              ? parsed.charges.filter(
                  (c: { name?: string }) => !isRenewalCharge(String(c?.name ?? "")),
                )
              : parsed.charges
            : buildChargesForCaseType(
                restoredCaseType,
                masters.charges ?? [],
                defaultProcessingFee,
                defaultRenewalFee,
              );
          setState({ ...parsed, charges: sanitizedCharges });
          setHydrated(true);
          toast.info("Resumed your unsaved loan application draft.", {
            description: "All entered details have been recovered.",
            action: {
              label: "Discard Draft",
              onClick: () => {
                localStorage.removeItem(DRAFT_STORAGE_KEY);
                window.location.reload();
              },
            },
          });
          return;
        }
      }
    } catch (e) {
      console.warn("Failed to restore draft from localStorage:", e);
    }

    setState({
      ...initialWizardState(ratePerGram),
      charges: buildChargesForCaseType(
        "fresh",
        masters.charges ?? [],
        defaultProcessingFee,
        defaultRenewalFee,
      ),
      loan: {
        ...initialWizardState(ratePerGram).loan,
        loanIdSerial: numbers.loanIdSerial,
        packetNumber: numbers.packetNumber,
        branchId: defaultBranch?.id ?? null,
      },
    });
    setHydrated(true);
    setTypeSelectionOpen(true);
  }, [
    masters,
    numbers,
    ratePerGram,
    hydrated,
    draftId,
    draftQuery.isLoading,
    draftQuery.data,
    defaultProcessingFee,
    defaultRenewalFee,
  ]);

  // Apply origination type passed via URL query (e.g. from sidebar submenu links).
  useEffect(() => {
    if (!hydrated || draftId || !requestedType) return;
    if (requestedType === "fresh") {
      setState((prev) => ({
        ...prev,
        charges: prev.charges.filter((c) => !isRenewalCharge(c.name)),
        loan: {
          ...prev.loan,
          caseType: "fresh",
          previousLoanId: null,
          previousLoanClosureAmount: 0,
          previousLoanOutstandingPrincipal: 0,
          previousLoanInterestDue: 0,
          previousLoanPenalty: 0,
        },
      }));
      setLoanTypeConfirmed(true);
      setTypeSelectionOpen(false);
      setSelectingActiveLoanType(null);
      setStep(0);
    } else {
      setLoanTypeConfirmed(false);
      setTypeSelectionOpen(true);
      setSelectingActiveLoanType(requestedType);
      setActiveLoanSearch("");
    }
  }, [hydrated, draftId, requestedType]);

  // Continuously persist state to localStorage only for fresh drafts so long pauses/reloads don't lose data
  useEffect(() => {
    if (!hydrated || draftId) return;
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota error
    }
  }, [state, hydrated, draftId]);

  const update = (patch: Partial<WizardState>) => setState((prev) => ({ ...prev, ...patch }));

  function handleSelectFreshLoan() {
    setState((prev) => ({
      ...prev,
      charges: prev.charges.filter((c) => !isRenewalCharge(c.name)),
      loan: {
        ...prev.loan,
        caseType: "fresh",
        previousLoanId: null,
        previousLoanClosureAmount: 0,
        previousLoanOutstandingPrincipal: 0,
        previousLoanInterestDue: 0,
        previousLoanPenalty: 0,
      },
    }));
    setLoanTypeConfirmed(true);
    setTypeSelectionOpen(false);
    setSelectingActiveLoanType(null);
    toast.info("Selected Fresh Loan Application.");
  }

  function handleSelectActiveLoan(
    selectedLoan: ActiveTransferLoan,
    transferType: "topup" | "renewal",
  ) {
    const cust = selectedLoan.customers;
    const addr = selectedLoan.customer_address;
    const kyc = selectedLoan.customer_kyc ?? [];
    const assets = selectedLoan.loan_assets ?? [];
    const photos = selectedLoan.loan_asset_photos ?? [];
    const bank = selectedLoan.loan_bank_details;

    setState((prev) => {
      const hasRenewal = prev.charges.some((c) => isRenewalCharge(c.name));
      const nextCharges = hasRenewal
        ? prev.charges
        : [
            ...prev.charges,
            {
              chargeMasterId:
                (masters?.charges ?? []).find((c) => isRenewalCharge(c.name))?.id ?? null,
              name: "Renewal Charges",
              chargeType: "percentage" as const,
              value: defaultRenewalFee,
              deductAtDisbursement: true,
              selected: true,
            },
          ];
      return {
        ...prev,
        charges: nextCharges,
        ornaments: assets.length
          ? assets.map((a: NonNullable<ActiveTransferLoan["loan_assets"]>[number]) => ({
              clientId: a.id || crypto.randomUUID(),
              itemName: a.item_name || "",
              otherOrnamentName: a.other_ornament_name || "",
              carat: Number(a.carat) || 22,
              quantity: Number(a.quantity) || 1,
              ratePerGram: Number(a.rate_per_gram) || ratePerGram,
              grossWeight: Number(a.gross_weight) || 0,
              stoneWeight: Number(a.stone_weight) || 0,
            }))
          : prev.ornaments,
        assetPhotos: photos.map(
          (p: NonNullable<ActiveTransferLoan["loan_asset_photos"]>[number]) => ({
            filePath: p.file_path || "",
            caption: p.caption || "",
          }),
        ),
        customer: {
          firstName: cust?.first_name ?? "",
          middleName: cust?.middle_name ?? "",
          lastName: cust?.last_name ?? "",
          fatherName: cust?.father_name ?? "",
          motherName: cust?.mother_name ?? "",
          spouseName: cust?.spouse_name ?? "",
          dateOfBirth: cust?.date_of_birth ?? "",
          gender: cust?.gender || "male",
          maritalStatus: cust?.marital_status || "single",
          education: cust?.education ?? "",
          occupationType: cust?.occupation_type ?? "",
          purposeOfLoan: cust?.purpose_of_loan ?? "",
          purposeOther: "",
          mobile: cust?.mobile ?? "",
          photoPath: cust?.photo_path ?? null,
        },
        address: {
          line1: addr?.line1 ?? "",
          city: addr?.city ?? "",
          district: addr?.district ?? "",
          state: addr?.state ?? "Rajasthan",
          pincode: addr?.pincode ?? "",
        },
        nominee: {
          name: cust?.nominee_name ?? "",
          relation: cust?.nominee_relation ?? "Spouse",
          mobile: cust?.nominee_mobile ?? "",
          address: cust?.nominee_address ?? "",
        },
        kyc: kyc.map((k: NonNullable<ActiveTransferLoan["customer_kyc"]>[number]) => ({
          clientId: k.id || crypto.randomUUID(),
          documentType: k.document_type || "",
          documentNumber: k.document_number || "",
          documentName: k.document_name || "",
          filePath: k.file_path || null,
        })),
        loan: {
          ...prev.loan,
          caseType: transferType,
          previousLoanId: selectedLoan.loan_id,
          previousLoanClosureAmount: Number(selectedLoan.closureAmount || 0),
          previousLoanOutstandingPrincipal: Number(selectedLoan.principalOutstanding || 0),
          previousLoanInterestDue: Number(selectedLoan.interestDueAsOnDate || 0),
          previousLoanPenalty: Number(selectedLoan.penalInterestAsOnDate || 0),
          goldOwnership: selectedLoan.gold_ownership || "Self-Purchased",
          roi: Number(selectedLoan.roi) || 12,
          tenureMonths: Number(selectedLoan.tenure_months) || 12,
          branchId: selectedLoan.branch_id || prev.loan.branchId,
        },
        bank: {
          bankId: bank?.bank_id ?? null,
          bankName: bank?.bank_name ?? "",
          ifscCode: bank?.ifsc_code ?? "",
          branchName: bank?.branch_name ?? "",
          accountNumber: bank?.account_number ?? "",
          accountHolderName: bank?.account_holder_name ?? "",
        },
      };
    });

    setLoanTypeConfirmed(true);
    setTypeSelectionOpen(false);
    setSelectingActiveLoanType(null);
    setStep(0);
    toast.success(
      `Prefilled details from loan ${selectedLoan.loan_id} for ${transferType === "topup" ? "Top-Up" : "Renewal"}!`,
      {
        description: `Previous loan closure amount of ₹${Number(selectedLoan.closureAmount).toLocaleString("en-IN")} will be deducted from net disbursal.`,
      },
    );
  }

  const mutation = useMutation({
    mutationFn: (submit: boolean) =>
      submitLoan({
        data: {
          customer: state.customer,
          address: state.address,
          nominee: state.nominee,
          kyc: state.kyc.map(({ documentType, documentNumber, documentName, filePath }) => ({
            documentType,
            documentNumber,
            documentName,
            filePath,
          })),
          ornaments: state.ornaments.map(
            ({
              itemName,
              otherOrnamentName,
              carat,
              quantity,
              ratePerGram,
              grossWeight,
              stoneWeight,
            }) => ({
              itemName,
              otherOrnamentName,
              carat,
              quantity,
              ratePerGram,
              grossWeight,
              stoneWeight,
            }),
          ),
          assetPhotos: state.assetPhotos,
          loan: {
            ...state.loan,
            loanId: `${LOAN_ID_PREFIX}${state.loan.loanIdSerial}`,
            loanDate: state.loan.loanDate || toISODate(new Date()),
            packetNumber: state.loan.packetNumber,
            goldRatePerGram: ratePerGram,
            goldOwnership: state.loan.goldOwnership,
          },
          bank: state.bank,
          charges: withGstCharges(
            state.charges.filter(
              (c) => c.selected && (state.loan.caseType !== "fresh" || !isRenewalCharge(c.name)),
            ),
            state.loan.loanAmount,
            gstPercent,
          ).map(({ chargeMasterId, name, chargeType, value, deductAtDisbursement }) => ({
            chargeMasterId,
            name,
            chargeType,
            value,
            deductAtDisbursement,
          })),
          submit,
        },
      }),
    onSuccess: (result, submitted) => {
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore removal error
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (submitted) {
        toast.success("Application submitted.", {
          description: `Loan ${result.loanId} has been sent to the Credit Manager for approval.`,
        });
      } else {
        toast.success(`Loan ${result.loanId} saved as a draft.`);
      }
      navigate({ to: "/loans/$loanId", params: { loanId: result.loanId } });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function validateStep(current: number): string | null {
    if (current === 0) {
      if (!ratePerGram) return "Set the rate per gram or today's gold rate before creating a loan.";
      const invalid = state.ornaments.some((o) => !o.itemName || o.grossWeight <= 0);
      if (invalid) return "Every ornament needs an item and a gross weight.";
    }
    if (current === 1) {
      const c = state.customer;
      if (!c.firstName || !c.lastName) return "Enter the customer's first and last name.";
      if (!/^[0-9]{10}$/.test(c.mobile)) return "Enter a valid 10-digit mobile number.";
      if (!c.dateOfBirth) return "Enter the customer's date of birth.";
      const a = state.address;
      if (!a.line1 || !a.city || !a.state || !/^[0-9]{6}$/.test(a.pincode))
        return "Complete the address including a valid 6-digit PIN code.";
    }
    if (current === 3) {
      if (!/^[0-9]{4,10}$/.test(state.loan.loanIdSerial)) return "Enter a valid loan number.";
      if (!/^[0-9]{1,10}$/.test(state.loan.packetNumber)) return "Enter the packet number.";
      if (!state.loan.branchId) return "Select the branch holding the ornaments.";
      if (state.loan.loanAmount <= 0) return "Enter the loan amount.";
      const eligible = goldTotals(state.ornaments, maxLtv).goldValue;
      if (state.loan.loanAmount > eligible)
        return "Loan amount cannot be more than the eligible amount from the ornaments.";
    }

    if (current === 4) {
      if (state.loan.disbursalMode !== "cash" && !state.bank.accountNumber)
        return "Bank account details are required for this disbursal mode.";
    }
    return null;
  }

  function goNext() {
    const error = validateStep(step);
    if (error) {
      toast.error(error);
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  if (mastersQuery.isLoading || !hydrated) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!loanTypeConfirmed && !draftId) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto py-4">
        <Card className="p-6 rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="text-xl font-bold text-slate-900">
              {selectingActiveLoanType === "topup"
                ? "Select Active Loan for Top-Up"
                : selectingActiveLoanType === "renewal"
                  ? "Select Active Loan for Renewal"
                  : "Select Loan Origination Type"}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {selectingActiveLoanType
                ? "Choose an active/disbursed loan account to pre-fill details and calculate closure deduction."
                : "Choose whether you are originating a fresh loan or topping up / renewing an existing active loan."}
            </p>
          </div>

          {selectingActiveLoanType === null ? (
            <div className="grid gap-4 pt-6 sm:grid-cols-3">
              {/* Fresh Loan Card */}
              <div
                onClick={handleSelectFreshLoan}
                className="group cursor-pointer rounded-2xl border-2 border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/40 p-5 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="size-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                    <Sparkles className="size-5" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">Fresh Loan</h3>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    Standard loan origination with new gold asset appraisal, KYC documents, and full
                    disbursal payout.
                  </p>
                </div>
                <div className="mt-5 pt-3 border-t border-slate-100">
                  <span className="text-xs font-semibold text-emerald-600">Start Fresh &rarr;</span>
                </div>
              </div>

              {/* Top-Up Loan Card */}
              <div
                onClick={() => setSelectingActiveLoanType("topup")}
                className="group cursor-pointer rounded-2xl border-2 border-slate-200 hover:border-amber-500 hover:bg-amber-50/40 p-5 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="size-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                    <TrendingUp className="size-5" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">Top-Up Loan</h3>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    Top up an active disbursed loan. Auto-prefills customer details and deducts
                    previous loan closure amount from payout.
                  </p>
                </div>
                <div className="mt-5 pt-3 border-t border-slate-100">
                  <span className="text-xs font-semibold text-amber-600">
                    Choose Active Loan &rarr;
                  </span>
                </div>
              </div>

              {/* Renewal Existing Loan Card */}
              <div
                onClick={() => setSelectingActiveLoanType("renewal")}
                className="group cursor-pointer rounded-2xl border-2 border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 p-5 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="size-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                    <RefreshCw className="size-5" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-base">Renewal Loan</h3>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    Renew an existing active loan into a new term with a fresh loan ID. Net
                    disbursal accounts for previous settlement.
                  </p>
                </div>
                <div className="mt-5 pt-3 border-t border-slate-100">
                  <span className="text-xs font-semibold text-blue-600">
                    Choose Active Loan &rarr;
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-4">
              <div className="flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs text-slate-600"
                  onClick={() => setSelectingActiveLoanType(null)}
                >
                  <ArrowLeft className="mr-1.5 size-3.5" /> Back to Loan Types
                </Button>
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-2.5 top-2.5 size-3.5 text-slate-400" />
                  <Input
                    placeholder="Search by Loan ID, Name, Mobile..."
                    value={activeLoanSearch}
                    onChange={(e) => setActiveLoanSearch(e.target.value)}
                    className="pl-8 text-xs h-9"
                  />
                </div>
              </div>

              {activeLoansQuery.isLoading ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  <Loader2 className="mx-auto size-6 animate-spin text-blue-600 mb-2" />
                  Loading active disbursed loans...
                </div>
              ) : (activeLoansQuery.data?.loans ?? []).length === 0 ? (
                <div className="py-10 text-center rounded-lg border border-dashed border-slate-200 p-6 text-sm text-slate-500">
                  No active or disbursed loans found in the system.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                  {(activeLoansQuery.data?.loans ?? [])
                    .filter((l) => {
                      if (!activeLoanSearch.trim()) return true;
                      const q = activeLoanSearch.toLowerCase();
                      const cust = l.customers;
                      const cName =
                        `${cust?.first_name || ""} ${cust?.last_name || ""}`.toLowerCase();
                      return (
                        l.loan_id.toLowerCase().includes(q) ||
                        cName.includes(q) ||
                        (cust?.mobile || "").includes(q) ||
                        String(l.packet_number || "")
                          .toLowerCase()
                          .includes(q)
                      );
                    })
                    .map((l) => {
                      const cust = l.customers;
                      const cName =
                        `${cust?.first_name || ""} ${cust?.last_name || ""}`.trim() || "Customer";
                      return (
                        <div
                          key={l.id}
                          className="rounded-xl border border-slate-200 bg-white p-3.5 hover:border-blue-400 hover:shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm">{l.loan_id}</span>
                              <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                                Packet: {l.packet_number}
                              </Badge>
                              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] py-0">
                                {String(l.status).toUpperCase()}
                              </Badge>
                            </div>
                            <p className="text-xs text-slate-700">
                              <span className="font-semibold">{cName}</span> | Mobile:{" "}
                              {cust?.mobile || "—"}
                            </p>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                              <span>
                                Sanctioned: ₹{Number(l.loan_amount).toLocaleString("en-IN")}
                              </span>
                              <span>
                                Principal Bal: ₹
                                {Number(l.principalOutstanding).toLocaleString("en-IN")}
                              </span>
                              <span>ROI: {l.roi}%</span>
                            </div>
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0">
                            <div className="text-left sm:text-right">
                              <span className="text-[10px] text-slate-500 block uppercase font-medium">
                                Net Closure Settlement:
                              </span>
                              <span className="text-sm font-bold text-amber-700">
                                ₹{Number(l.closureAmount).toLocaleString("en-IN")}
                              </span>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              className={
                                selectingActiveLoanType === "topup"
                                  ? "bg-amber-600 hover:bg-amber-700 text-white text-xs h-7"
                                  : "bg-blue-600 hover:bg-blue-700 text-white text-xs h-7"
                              }
                              onClick={() => handleSelectActiveLoan(l, selectingActiveLoanType)}
                            >
                              {selectingActiveLoanType === "topup"
                                ? "Select for Top-Up"
                                : "Select for Renewal"}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Loan Type Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
            Loan Type:
          </span>
          {state.loan.caseType === "topup" ? (
            <Badge className="bg-amber-100 text-amber-900 border-amber-300 font-semibold gap-1 text-xs py-1">
              <TrendingUp className="size-3.5" /> Top-Up Loan
              {state.loan.previousLoanId
                ? ` (Prev A/c: ${state.loan.previousLoanId} | Closure Deduction: ₹${Number(state.loan.previousLoanClosureAmount || 0).toLocaleString("en-IN")})`
                : ""}
            </Badge>
          ) : state.loan.caseType === "renewal" ? (
            <Badge className="bg-blue-100 text-blue-900 border-blue-300 font-semibold gap-1 text-xs py-1">
              <RefreshCw className="size-3.5" /> Renewal Existing Loan
              {state.loan.previousLoanId
                ? ` (Prev A/c: ${state.loan.previousLoanId} | Closure Deduction: ₹${Number(state.loan.previousLoanClosureAmount || 0).toLocaleString("en-IN")})`
                : ""}
            </Badge>
          ) : (
            <Badge variant="secondary" className="font-semibold gap-1 text-xs py-1">
              <Sparkles className="size-3.5 text-emerald-600" /> Fresh Loan
            </Badge>
          )}
        </div>
      </div>

      <Card className="p-2.5 rounded-2xl border border-slate-200/70 bg-white shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((label, index) => {
            const activeStep = index === step;
            const done = index < step;
            return (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => (index < step ? setStep(index) : undefined)}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-150 ${
                    activeStep
                      ? "bg-[#2563eb] text-white shadow-xs"
                      : done
                        ? "bg-blue-50 text-blue-600 hover:bg-blue-100/70"
                        : "bg-slate-50 text-slate-400 hover:bg-slate-100/80 hover:text-slate-600"
                  }`}
                >
                  <span
                    className={`num size-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      activeStep
                        ? "bg-white/25 text-white"
                        : done
                          ? "bg-blue-200/60 text-blue-700"
                          : "bg-slate-200/60 text-slate-500"
                    }`}
                  >
                    {done ? <Check className="size-3" /> : index + 1}
                  </span>
                  {label}
                </button>
              </li>
            );
          })}
        </ol>
      </Card>

      {step === 0 ? (
        <StepGoldAssets
          state={state}
          update={update}
          items={masters?.items ?? []}
          marketGoldRate={marketGoldRate}
          ratePerGram={ratePerGram}
          maxLtvPercent={maxLtv}
        />
      ) : null}
      {step === 1 ? <StepCustomer state={state} update={update} /> : null}
      {step === 2 ? <StepKyc state={state} update={update} /> : null}
      {step === 3 ? (
        <StepTerms
          state={state}
          update={update}
          branches={masters?.branches ?? []}
          maxLtvPercent={maxLtv}
        />
      ) : null}
      {step === 4 ? (
        <StepBankCharges
          state={state}
          update={update}
          banks={masters?.banks ?? []}
          gstPercent={gstPercent}
        />
      ) : null}
      {step === 5 ? (
        <StepReview state={state} maxLtvPercent={maxLtv} gstPercent={gstPercent} />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Button
          variant="outline"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || mutation.isPending}
        >
          <ArrowLeft className="mr-2 size-4" />
          Back
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            type="button"
            className="text-slate-500 hover:text-rose-600 hover:bg-rose-50"
            onClick={() => {
              if (window.confirm("Clear all entered details and start a fresh application?")) {
                try {
                  localStorage.removeItem(DRAFT_STORAGE_KEY);
                } catch {
                  // ignore removal error
                }
                window.location.reload();
              }
            }}
          >
            Clear form
          </Button>
          <Button
            variant="secondary"
            onClick={() => mutation.mutate(false)}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Save as draft
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={goNext}>
              Next
              <ArrowRight className="ml-2 size-4" />
            </Button>
          ) : (
            <Button onClick={() => mutation.mutate(true)} disabled={mutation.isPending}>
              {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Submit application
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
