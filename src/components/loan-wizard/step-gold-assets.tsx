import { ImagePlus, Loader2, Trash2 } from "lucide-react";

import { InfoTip } from "@/components/app/info-tip";

import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DecimalInput } from "@/components/ui/decimal-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { CARAT_OPTIONS, GOLD_OWNERSHIP_OPTIONS } from "@/lib/constants";
import { formatCurrency, formatNumber } from "@/lib/format";
import { goldTotals, netWeight, ornamentAmount, weight22c } from "@/lib/gold";
import { emptyOrnament, type WizardState } from "@/components/loan-wizard/types";

type Props = {
  state: WizardState;
  update: (patch: Partial<WizardState>) => void;
  items: { id: string; name: string }[];
  marketGoldRate: number;
  ratePerGram: number;
  maxLtvPercent: number;
};

export function StepGoldAssets({
  state,
  update,
  items,
  marketGoldRate,
  ratePerGram,
  maxLtvPercent,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const totals = goldTotals(state.ornaments, maxLtvPercent);
  const valueAtTodayRate = totals.weight22c * marketGoldRate;

  function patchOrnament(clientId: string, patch: Partial<WizardState["ornaments"][number]>) {
    update({
      ornaments: state.ornaments.map((o) => (o.clientId === clientId ? { ...o, ...patch } : o)),
    });
  }

  async function handlePhotos(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      const uploaded: { filePath: string; caption: string }[] = [];
      const newPreviews: Record<string, string> = {};
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) {
          toast.error(`${file.name} is not an image. Only JPG, PNG or WEBP are allowed.`);
          continue;
        }
        if (file.size > 5 * 1024 * 1024) {
          toast.error(`${file.name} is larger than 5 MB.`);
          continue;
        }
        const path = `${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
        const { error } = await supabase.storage.from("loan-assets").upload(path, file, {
          cacheControl: "3600",
          upsert: false,
        });
        if (error) {
          toast.error(`Could not upload ${file.name}: ${error.message}`);
          continue;
        }
        uploaded.push({ filePath: path, caption: file.name });
        newPreviews[path] = URL.createObjectURL(file);
      }
      if (uploaded.length) {
        setPreviews((current) => ({ ...current, ...newPreviews }));
        update({ assetPhotos: [...state.assetPhotos, ...uploaded] });
        toast.success(`${uploaded.length} photograph${uploaded.length > 1 ? "s" : ""} attached.`);
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removePhoto(filePath: string) {
    await supabase.storage.from("loan-assets").remove([filePath]);
    setPreviews((current) => {
      const next = { ...current };
      delete next[filePath];
      return next;
    });
    update({ assetPhotos: state.assetPhotos.filter((p) => p.filePath !== filePath) });
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="field-label">Gold Asset Details</p>
          </div>
          <Button
            variant="outline"
            onClick={() => update({ ornaments: [...state.ornaments, emptyOrnament(ratePerGram)] })}
          >
            Add ornament
          </Button>
        </div>

        {/* Gold Ownership Declaration */}
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
          <div>
            <Label htmlFor="gold-ownership-select" className="text-xs font-semibold text-slate-800">
              Gold Ownership
            </Label>
            <p className="text-[11px] text-slate-500">
              Select ownership type of the gold ornaments (Ancestral, Gifted, or Self-Purchased).
            </p>
          </div>
          <div className="w-full sm:w-56">
            <Select
              value={state.loan.goldOwnership ?? "Self-Purchased"}
              onValueChange={(val: "Ancestral" | "Gifted" | "Self-Purchased") =>
                update({ loan: { ...state.loan, goldOwnership: val } })
              }
            >
              <SelectTrigger id="gold-ownership-select" className="h-9 bg-white">
                <SelectValue placeholder="Select ownership" />
              </SelectTrigger>
              <SelectContent>
                {GOLD_OWNERSHIP_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={opt}>
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                <TableHead className="min-w-44">Ornament</TableHead>
                <TableHead className="w-24">Carat</TableHead>
                <TableHead className="w-20">Qty</TableHead>
                <TableHead className="w-28">Rate / g</TableHead>
                <TableHead className="w-28">Gross Wt (g)</TableHead>
                <TableHead className="w-28">Stone Wt (g)</TableHead>
                <TableHead className="w-24 text-right">Net Wt</TableHead>
                <TableHead className="w-24 text-right">22C Wt</TableHead>
                <TableHead className="w-32 text-right">Amount</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.ornaments.map((ornament, index) => (
                <TableRow key={ornament.clientId}>
                  <TableCell className="num text-muted-foreground">{index + 1}</TableCell>
                  <TableCell>
                    <Select
                      value={ornament.itemName}
                      onValueChange={(value) =>
                        patchOrnament(ornament.clientId, { itemName: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select ornament" />
                      </SelectTrigger>
                      <SelectContent>
                        {items.map((item) => (
                          <SelectItem key={item.id} value={item.name}>
                            {item.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {ornament.itemName.toLowerCase().includes("other") ? (
                      <Input
                        className="mt-2"
                        placeholder="Specify ornament"
                        value={ornament.otherOrnamentName}
                        onChange={(e) =>
                          patchOrnament(ornament.clientId, { otherOrnamentName: e.target.value })
                        }
                      />
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Select
                      value={String(ornament.carat)}
                      onValueChange={(value) =>
                        patchOrnament(ornament.clientId, { carat: Number(value) })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CARAT_OPTIONS.map((carat) => (
                          <SelectItem key={carat} value={String(carat)}>
                            {carat}C
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <DecimalInput
                      decimals={0}
                      min={1}
                      value={ornament.quantity}
                      onValueChange={(quantity) => patchOrnament(ornament.clientId, { quantity })}
                    />
                  </TableCell>
                  <TableCell>
                    <DecimalInput
                      decimals={2}
                      min={0}
                      value={ornament.ratePerGram}
                      onValueChange={(ratePerGram) =>
                        patchOrnament(ornament.clientId, { ratePerGram })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <DecimalInput
                      decimals={2}
                      min={0}
                      blankWhenZero
                      placeholder="0.000"
                      value={ornament.grossWeight}
                      onValueChange={(grossWeight) =>
                        patchOrnament(ornament.clientId, { grossWeight })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <DecimalInput
                      decimals={2}
                      min={0}
                      blankWhenZero
                      placeholder="0.000"
                      value={ornament.stoneWeight}
                      onValueChange={(stoneWeight) =>
                        patchOrnament(ornament.clientId, { stoneWeight })
                      }
                    />
                  </TableCell>
                  <TableCell className="num text-right">
                    {formatNumber(netWeight(ornament), 2)}
                  </TableCell>
                  <TableCell className="num text-right">
                    {formatNumber(weight22c(ornament), 2)}
                  </TableCell>
                  <TableCell className="num text-right font-medium">
                    {formatCurrency(ornamentAmount(ornament))}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove ornament"
                      disabled={state.ornaments.length === 1}
                      onClick={() =>
                        update({
                          ornaments: state.ornaments.filter(
                            (o) => o.clientId !== ornament.clientId,
                          ),
                        })
                      }
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={5}>Totals</TableCell>
                <TableCell className="num">{formatNumber(totals.grossWeight, 2)}</TableCell>
                <TableCell className="num">{formatNumber(totals.stoneWeight, 2)}</TableCell>
                <TableCell className="num text-right">
                  {formatNumber(totals.netWeight, 2)}
                </TableCell>
                <TableCell className="num text-right">
                  {formatNumber(totals.weight22c, 2)}
                </TableCell>
                <TableCell className="num text-right">{formatCurrency(totals.goldValue)}</TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          </Table>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
            <p className="field-label">Total 22C weight</p>
            <p className="num mt-1 text-lg font-bold text-slate-900">
              {formatNumber(totals.weight22c, 2)} g
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-1.5">
              <p className="field-label">Gold Value as per Today's Rate</p>
              <InfoTip
                text={`Total 22C weight × today's gold rate of ${formatCurrency(marketGoldRate)} per gram.`}
              />
            </div>
            <p className="num mt-1 text-lg font-bold text-slate-900">
              {formatCurrency(valueAtTodayRate)}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-3.5">
            <div className="flex items-center gap-1.5">
              <p className="field-label text-blue-900">Eligible Loan Amount as per current RPG</p>
              <InfoTip
                text={`Total 22C weight appraised at current Rate per Gram of ${formatCurrency(ratePerGram)}.`}
              />
            </div>
            <p className="num mt-1 text-lg font-bold text-blue-700">
              {formatCurrency(totals.goldValue)}
            </p>
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="field-label">Ornament photographs</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Image files only (JPG, PNG or WEBP), up to 5 MB each.
            </p>
          </div>
          <Button variant="outline" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <ImagePlus className="mr-2 size-4" />
            )}
            Add photographs
          </Button>
          <Input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            onChange={(e) => handlePhotos(e.target.files)}
          />
        </div>

        {state.assetPhotos.length ? (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {state.assetPhotos.map((photo) => (
              <li
                key={photo.filePath}
                className="group relative overflow-hidden rounded-md border border-border bg-secondary"
              >
                {previews[photo.filePath] ? (
                  <img
                    src={previews[photo.filePath]}
                    alt={photo.caption}
                    className="aspect-square w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center">
                    <ImagePlus className="size-6 text-muted-foreground/50" />
                  </div>
                )}
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                  <span className="truncate text-[0.6875rem] text-muted-foreground">
                    {photo.caption}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${photo.caption}`}
                    onClick={() => removePhoto(photo.filePath)}
                    className="rounded p-1 text-muted-foreground transition-colors hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
            No photographs attached yet.
          </p>
        )}
      </Card>
    </div>
  );
}
