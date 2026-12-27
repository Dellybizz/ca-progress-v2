"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function SampleForm() {
  const [savedName, setSavedName] = useState("");
  const [errors, setErrors] = useState<{ name?: string; subject?: string }>({});

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get("name") ?? "").trim();
    const nextErrors = {
      name: name.length < 2 ? "Enter at least two characters." : undefined,
      subject: values.get("subject") ? undefined : "Choose a subject.",
    };
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.subject) {
      setSavedName("");
      const firstInvalid = form.elements.namedItem(nextErrors.name ? "name" : "subject");
      if (firstInvalid instanceof HTMLElement) firstInvalid.focus();
      return;
    }
    setSavedName(name);
  }

  return <Card>
    <CardHeader title="Form validation" description="Submit the empty form to test field errors. Fill it in to test a successful submission."/>
    <CardBody>
      <form aria-label="Sample study form" noValidate className="ca:grid ca:gap-3" onSubmit={submit}
        onReset={() => { setErrors({}); setSavedName(""); }}>
        <Input name="name" label="Sample name" required hint="Use any example name." error={errors.name}
          onChange={() => setErrors(current => ({ ...current, name: undefined }))}/>
        <Select name="subject" label="Sample form subject" required error={errors.subject}
          onChange={() => setErrors(current => ({ ...current, subject: undefined }))}>
          <option value="">Select a subject</option><option value="accounts">Accounting</option><option value="law">Law</option>
        </Select>
        <Textarea name="notes" label="Sample notes" hint="Optional" rows={2}/>
        <div className="ca:flex ca:flex-wrap ca:gap-2">
          <Button type="submit">Submit sample form</Button>
          <Button type="reset" variant="secondary">Reset sample form</Button>
        </div>
        {savedName && <p role="status">Sample saved for {savedName}.</p>}
      </form>
    </CardBody>
  </Card>;
}
