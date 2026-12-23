import { Loader2, UserRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  DISTRICTS_BY_STATE,
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INDIAN_STATES,
  MARITAL_OPTIONS,
  NOMINEE_RELATION_OPTIONS,
  OCCUPATION_OPTIONS,
  PURPOSE_OPTIONS,
} from "@/lib/constants";
import { toSentenceCase } from "@/lib/format";
import type { WizardState } from "@/components/loan-wizard/types";

type Props = {
  state: WizardState;
  update: (patch: Partial<WizardState>) => void;
};

export function StepCustomer({ state, update }: Props) {
  const [uploading, setUploading] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const c = state.customer;
  const a = state.address;
  const districts = DISTRICTS_BY_STATE[a.state] ?? [];

  const setCustomer = (patch: Partial<WizardState["customer"]>) =>
    update({ customer: { ...c, ...patch } });
  const setAddress = (patch: Partial<WizardState["address"]>) =>
    update({ address: { ...a, ...patch } });

  async function handlePhoto(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("The photograph must be an image file (JPG or PNG).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("The photograph must be under 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const path = `${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("customer-photos").upload(path, file);
      if (error) {
        toast.error(`Could not upload the photo: ${error.message}`);
        return;
      }
      setPhotoPreview(URL.createObjectURL(file));
      setCustomer({ photoPath: path });
      toast.success("Customer photograph attached.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="field-label">Customer details</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="First name" required>
            <Input
              value={c.firstName}
              onChange={(e) => setCustomer({ firstName: toSentenceCase(e.target.value) })}
            />
          </Field>
          <Field label="Middle name">
            <Input
              value={c.middleName}
              onChange={(e) => setCustomer({ middleName: toSentenceCase(e.target.value) })}
            />
          </Field>
          <Field label="Last name" required>
            <Input
              value={c.lastName}
              onChange={(e) => setCustomer({ lastName: toSentenceCase(e.target.value) })}
            />
          </Field>
          <Field label="Father's name">
            <Input
              value={c.fatherName}
              onChange={(e) => setCustomer({ fatherName: toSentenceCase(e.target.value) })}
            />
          </Field>
          <Field label="Mother's name">
            <Input
              value={c.motherName}
              onChange={(e) => setCustomer({ motherName: toSentenceCase(e.target.value) })}
            />
          </Field>
          <Field label="Marital status" required>
            <Select
              value={c.maritalStatus}
              onValueChange={(value) =>
                setCustomer({
                  maritalStatus: value as typeof c.maritalStatus,
                  ...(value === "married" ? {} : { spouseName: "" }),
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MARITAL_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {c.maritalStatus === "married" ? (
            <Field label="Spouse name">
              <Input
                value={c.spouseName}
                onChange={(e) => setCustomer({ spouseName: toSentenceCase(e.target.value) })}
              />
            </Field>
          ) : null}

          <Field label="Date of birth" required>
            <Input
              type="date"
              value={c.dateOfBirth}
              onChange={(e) => setCustomer({ dateOfBirth: e.target.value })}
            />
          </Field>
          <Field label="Gender" required>
            <Select
              value={c.gender}
              onValueChange={(value) => setCustomer({ gender: value as typeof c.gender })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GENDER_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Mobile number" required>
            <Input
              className="num"
              inputMode="numeric"
              maxLength={10}
              value={c.mobile}
              onChange={(e) => setCustomer({ mobile: e.target.value.replace(/\D/g, "") })}
            />
          </Field>
          <Field label="Education">
            <Select
              value={c.education}
              onValueChange={(value) => setCustomer({ education: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                {EDUCATION_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Occupation">
            <Select
              value={c.occupationType}
              onValueChange={(value) => setCustomer({ occupationType: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                {OCCUPATION_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Purpose of loan">
            <Select
              value={c.purposeOfLoan}
              onValueChange={(value) => setCustomer({ purposeOfLoan: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                {PURPOSE_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {c.purposeOfLoan === "Others" ? (
            <Field label="Specify purpose">
              <Input
                value={c.purposeOther}
                onChange={(e) => setCustomer({ purposeOther: e.target.value })}
              />
            </Field>
          ) : null}
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="field-label">Customer photograph</Label>
            <div className="flex items-start gap-3">
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handlePhoto(e.target.files?.[0] ?? null)}
                  />
                  {uploading ? (
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  Image only (JPG, PNG or WEBP), up to 5 MB.
                </p>
              </div>
              <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-secondary">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Customer photograph preview"
                    className="size-full object-cover"
                  />
                ) : (
                  <UserRound className="size-7 text-muted-foreground/50" />
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <p className="field-label">Current address</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Write the full address in one line as it appears on the address proof.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <Label className="field-label">
              Address<span className="text-brand-red"> *</span>
            </Label>
            <Textarea
              rows={2}
              value={a.line1}
              onChange={(e) => setAddress({ line1: e.target.value })}
              placeholder="House / street / area"
            />
          </div>
          <Field label="State" required>
            <Select
              value={a.state}
              onValueChange={(value) => setAddress({ state: value, district: "" })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select state" />
              </SelectTrigger>
              <SelectContent>
                {INDIAN_STATES.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="District" required>
            {districts.length ? (
              <Select value={a.district} onValueChange={(value) => setAddress({ district: value })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select district" />
                </SelectTrigger>
                <SelectContent>
                  {districts.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                value={a.district}
                onChange={(e) => setAddress({ district: toSentenceCase(e.target.value) })}
              />
            )}
          </Field>
          <Field label="City / Town" required>
            <Input
              value={a.city}
              onChange={(e) => setAddress({ city: toSentenceCase(e.target.value) })}
            />
          </Field>
          <Field label="PIN code" required>
            <Input
              className="num"
              inputMode="numeric"
              maxLength={6}
              value={a.pincode}
              onChange={(e) => setAddress({ pincode: e.target.value.replace(/\D/g, "") })}
            />
          </Field>
        </div>
      </Card>

      <Card className="p-4">
        <p className="field-label">Nominee details</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Nominee in respect of pledged gold jewellery/ornaments in custody of Fuji Global Finance.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Nominee name">
            <Input
              placeholder="Full name of nominee"
              value={state.nominee.name}
              onChange={(e) =>
                update({
                  nominee: { ...state.nominee, name: toSentenceCase(e.target.value) },
                })
              }
            />
          </Field>
          <Field label="Relationship with borrower">
            <Select
              value={state.nominee.relation}
              onValueChange={(val) =>
                update({
                  nominee: { ...state.nominee, relation: val },
                })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Select relation" />
              </SelectTrigger>
              <SelectContent>
                {NOMINEE_RELATION_OPTIONS.map((relation) => (
                  <SelectItem key={relation} value={relation}>
                    {relation}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Nominee mobile">
            <Input
              className="num"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              placeholder="10-digit mobile"
              value={state.nominee.mobile}
              onChange={(e) =>
                update({
                  nominee: { ...state.nominee, mobile: e.target.value.replace(/\D/g, "") },
                })
              }
            />
          </Field>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <Label className="field-label">Nominee address</Label>
            <Textarea
              rows={2}
              placeholder="Full residential address of nominee"
              value={state.nominee.address}
              onChange={(e) =>
                update({
                  nominee: { ...state.nominee, address: e.target.value },
                })
              }
            />
          </div>
        </div>
      </Card>
    </div>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="field-label">
        {label}
        {required ? <span className="text-brand-red"> *</span> : null}
      </Label>
      {children}
    </div>
  );
}
