import { FileText, Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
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
import { supabase } from "@/integrations/supabase/client";
import { KYC_DOCUMENT_TYPES } from "@/lib/constants";
import type { KycDraft, WizardState } from "@/components/loan-wizard/types";

type Props = {
  state: WizardState;
  update: (patch: Partial<WizardState>) => void;
};

export function StepKyc({ state, update }: Props) {
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, { url: string; isPdf: boolean }>>({});

  function addDocument() {
    const doc: KycDraft = {
      clientId: crypto.randomUUID(),
      documentType: "",
      documentNumber: "",
      documentName: "",
      filePath: null,
    };
    update({ kyc: [...state.kyc, doc] });
  }

  function patchDocument(clientId: string, patch: Partial<KycDraft>) {
    update({
      kyc: state.kyc.map((doc) => (doc.clientId === clientId ? { ...doc, ...patch } : doc)),
    });
  }

  async function upload(clientId: string, file: File | null) {
    if (!file) return;
    const isPdf = file.type === "application/pdf";
    if (!isPdf && !file.type.startsWith("image/")) {
      toast.error("Only image files (JPG, PNG) or PDF documents can be attached.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(`${file.name} is larger than 5 MB. Attach a smaller file.`);
      return;
    }
    setUploadingId(clientId);
    try {
      const path = `${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
      const { error } = await supabase.storage.from("kyc-documents").upload(path, file);
      if (error) {
        toast.error(`Could not upload the document: ${error.message}`);
        return;
      }
      setPreviews((current) => ({
        ...current,
        [clientId]: { url: URL.createObjectURL(file), isPdf },
      }));
      patchDocument(clientId, { filePath: path, documentName: file.name });
      toast.success("Document attached.");
    } finally {
      setUploadingId(null);
    }
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="field-label">KYC documents</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Attach identity and address proof. Files are stored in private storage.
          </p>
        </div>
        <Button variant="outline" onClick={addDocument}>
          <Plus className="mr-2 size-4" />
          Add document
        </Button>
      </div>

      {state.kyc.length === 0 ? (
        <p className="mt-6 rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No KYC documents added yet.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {state.kyc.map((doc) => (
            <div
              key={doc.clientId}
              className="grid gap-4 rounded-md border border-border p-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="space-y-1.5">
                <Label className="field-label">Document type</Label>
                <Select
                  value={doc.documentType}
                  onValueChange={(value) => patchDocument(doc.clientId, { documentType: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    {KYC_DOCUMENT_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="field-label">Document number</Label>
                <Input
                  value={doc.documentNumber}
                  onChange={(e) =>
                    patchDocument(doc.clientId, { documentNumber: e.target.value.toUpperCase() })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label className="field-label">File</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    onChange={(e) => upload(doc.clientId, e.target.files?.[0] ?? null)}
                  />
                  {uploadingId === doc.clientId ? (
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">Image or PDF, up to 5 MB.</p>
              </div>
              <div className="space-y-1.5">
                <Label className="field-label">Preview</Label>
                {previews[doc.clientId] ? (
                  previews[doc.clientId]!.isPdf ? (
                    <a
                      href={previews[doc.clientId]!.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-24 items-center justify-center gap-2 rounded-md border border-border bg-secondary text-sm text-primary hover:underline"
                    >
                      <FileText className="size-4" /> Open PDF
                    </a>
                  ) : (
                    <a href={previews[doc.clientId]!.url} target="_blank" rel="noreferrer">
                      <img
                        src={previews[doc.clientId]!.url}
                        alt={doc.documentName || "Document preview"}
                        className="h-24 w-full rounded-md border border-border object-cover"
                      />
                    </a>
                  )
                ) : (
                  <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
                    {doc.filePath ? doc.documentName : "Nothing attached"}
                  </div>
                )}
              </div>
              <div className="flex items-end">
                <Button
                  variant="ghost"
                  onClick={() =>
                    update({ kyc: state.kyc.filter((d) => d.clientId !== doc.clientId) })
                  }
                >
                  <Trash2 className="mr-2 size-4 text-destructive" />
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
