import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod/v4";
import type { Subject } from "@shared/types";
import { Button } from "./ui/button";
import { FieldError, Input, Label, Textarea } from "./ui/misc";

const schema = z.object({
  name: z.string().trim().min(2, "Bitte gib einen Fachnamen ein (mind. 2 Zeichen)").max(80, "Maximal 80 Zeichen"),
  program: z.string().trim().max(80).optional(),
  description: z.string().trim().max(400, "Maximal 400 Zeichen").optional(),
  examDate: z.string().optional(),
  topics: z.string().max(3000),
});
export type SubjectFormValues = z.infer<typeof schema>;

export function parseTopics(text: string): string[] {
  return [...new Set(text.split(/\n|;/).map((t) => t.replace(/^[-•*\d.)\s]+/, "").trim()).filter((t) => t.length > 0 && t.length <= 120))];
}

export function SubjectForm({
  initial,
  withTopics = true,
  submitLabel,
  onSubmit,
}: {
  initial?: Partial<Subject>;
  withTopics?: boolean;
  submitLabel: string;
  onSubmit: (v: { name: string; program?: string; description?: string; examDate?: string; topics: string[] }) => void;
}) {
  const { register, handleSubmit, formState } = useForm<SubjectFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: initial?.name ?? "", program: initial?.program ?? "", description: initial?.description ?? "", examDate: initial?.examDate ?? "", topics: "" },
  });
  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit((v) => {
        const topics = parseTopics(v.topics);
        onSubmit({ name: v.name, program: v.program || undefined, description: v.description || undefined, examDate: v.examDate || undefined, topics });
      })}
    >
      <div className="space-y-1.5">
        <Label htmlFor="sf-name">Fachname *</Label>
        <Input id="sf-name" placeholder="z. B. Wirtschaftsinformatik" autoFocus {...register("name")} />
        <FieldError message={formState.errors.name?.message} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sf-program">Studiengang / Semester</Label>
          <Input id="sf-program" placeholder="optional" {...register("program")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sf-exam">Prüfungstermin</Label>
          <Input id="sf-exam" type="date" {...register("examDate")} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="sf-desc">Beschreibung</Label>
        <Textarea id="sf-desc" rows={2} placeholder="optional" {...register("description")} />
        <FieldError message={formState.errors.description?.message} />
      </div>
      {withTopics && (
        <div className="space-y-1.5">
          <Label htmlFor="sf-topics">Prüfungsthemen</Label>
          <Textarea id="sf-topics" rows={6} placeholder={"Ein Thema pro Zeile, z. B.\nDatenbanken\nNormalisierung\nERP-Systeme"} {...register("topics")} />
          <p className="text-xs text-slate-500">Optional – Themen entstehen auch automatisch, wenn du danach Vorlesungsfolien oder Skripte hochlädst.</p>
          <FieldError message={formState.errors.topics?.message} />
        </div>
      )}
      <div className="flex justify-end pt-2">
        <Button type="submit">{submitLabel}</Button>
      </div>
    </form>
  );
}
