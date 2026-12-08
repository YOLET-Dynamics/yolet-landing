"use client";

import type { FormEvent, ReactElement, ReactNode } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, ChevronLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, type DefaultValues } from "react-hook-form";
import {
  COMPANY_SIZE_OPTIONS,
  INDUSTRY_OPTIONS,
  SERVICE_OPTIONS,
  scheduleSubmissionSchema,
  type ScheduleSubmission,
} from "@/lib/schedule-schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type ScheduleField = keyof ScheduleSubmission;

type ScheduleApiError = {
  error?: string;
  fieldErrors?: Partial<Record<ScheduleField, string[]>>;
};

type FormStep = {
  id: "contact" | "company" | "project";
  title: string;
  fields: readonly ScheduleField[];
};

const FORM_STEPS = [
  {
    id: "contact",
    title: "Contact details",
    fields: ["firstName", "lastName", "email", "phone"],
  },
  {
    id: "company",
    title: "Company details",
    fields: ["company", "location", "industry", "companySize"],
  },
  {
    id: "project",
    title: "Project details",
    fields: ["services", "projectDescription"],
  },
] satisfies readonly FormStep[];

const FIELD_SURFACE_CLASS =
  "rounded-lg border-ring bg-background placeholder:text-muted-foreground aria-[invalid=true]:border-destructive focus-visible:ring-primary";

const SEND_ERROR =
  "Your request could not be sent right now. Please try again in a moment.";

type FormFieldProps = {
  children: ReactNode;
  description?: string;
  error?: string;
  label: string;
  htmlFor: string;
};

function FormField({
  children,
  description,
  error,
  label,
  htmlFor,
}: FormFieldProps): ReactElement {
  return (
    <div className="space-y-2.5">
      <Label htmlFor={htmlFor} className="text-sm text-white/[0.78]">
        {label}
      </Label>
      {description ? (
        <p id={`${htmlFor}-description`} className="text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-sm text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function getDefaultValues(startedAt: number): DefaultValues<ScheduleSubmission> {
  return {
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    company: "",
    location: "",
    projectDescription: "",
    honeypot: "",
    startedAt,
  };
}

export function ScheduleForm(): ReactElement {
  const startedAtRef = useRef<number>(Date.now());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const rejectedFieldRef = useRef<ScheduleField | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [serverError, setServerError] = useState("");

  const form = useForm<ScheduleSubmission>({
    resolver: zodResolver(scheduleSubmissionSchema),
    defaultValues: getDefaultValues(startedAtRef.current),
    mode: "onBlur",
  });

  const currentStep = FORM_STEPS[currentStepIndex];
  const currentView = isSubmitted ? "success" : currentStep.id;
  const previousView = useRef(currentView);
  const isLastStep = currentStepIndex === FORM_STEPS.length - 1;
  const { errors, isSubmitting } = form.formState;
  const { setFocus } = form;
  const submitHandler = form.handleSubmit(onSubmit);

  useEffect(() => {
    if (previousView.current !== currentView) {
      previousView.current = currentView;
      headingRef.current?.focus();
    }
  }, [currentView]);

  useEffect(() => {
    const field = rejectedFieldRef.current;
    if (isSubmitting || !field) {
      return;
    }

    rejectedFieldRef.current = null;
    const focusedElement = document.activeElement;
    if (focusedElement === submitButtonRef.current || focusedElement === document.body) {
      setFocus(field);
    }
  }, [isSubmitting, setFocus]);

  function fieldProps(name: ScheduleField, descriptionId?: string) {
    const hasError = Boolean(errors[name]);
    const describedBy = [descriptionId, hasError ? `${name}-error` : undefined]
      .filter(Boolean)
      .join(" ");

    return {
      id: name,
      "aria-invalid": hasError,
      "aria-describedby": describedBy || undefined,
    };
  }

  async function onSubmit(values: ScheduleSubmission): Promise<void> {
    setServerError("");

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30_000);

    try {
      const response = await fetch("/api/schedule", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(values),
        signal: controller.signal,
      });

      if (!response.ok) {
        const result = (await response.json().catch((): null => null)) as
          | ScheduleApiError
          | null;
        const fieldErrors = result?.fieldErrors;

        if (fieldErrors) {
          let firstInvalidStepIndex = -1;

          for (const [index, step] of FORM_STEPS.entries()) {
            for (const field of step.fields) {
              const message = fieldErrors[field]?.[0];
              if (typeof message === "string" && message) {
                form.setError(field, { type: "server", message });
                if (firstInvalidStepIndex === -1) {
                  firstInvalidStepIndex = index;
                  if (index === currentStepIndex) {
                    rejectedFieldRef.current = field;
                  }
                }
              }
            }
          }

          if (firstInvalidStepIndex >= 0) {
            setCurrentStepIndex(firstInvalidStepIndex);
          }
        }

        setServerError(
          typeof result?.error === "string" && result.error ? result.error : SEND_ERROR,
        );
        return;
      }
    } catch {
      setServerError(SEND_ERROR);
      return;
    } finally {
      window.clearTimeout(timeout);
    }

    startedAtRef.current = Date.now();
    form.reset(getDefaultValues(startedAtRef.current));
    setIsSubmitted(true);
  }

  async function goToNextStep(): Promise<void> {
    const isValid = await form.trigger([...currentStep.fields], {
      shouldFocus: true,
    });

    if (isValid) {
      setServerError("");
      setCurrentStepIndex(currentStepIndex + 1);
    }
  }

  function goToPreviousStep(): void {
    setServerError("");
    setCurrentStepIndex(currentStepIndex - 1);
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    if (isLastStep) {
      void submitHandler(event);
    } else {
      void goToNextStep();
    }
  }

  if (isSubmitted) {
    return (
      <div className="space-y-5 border-t border-border pt-8">
        <CheckCircle2 aria-hidden="true" className="h-6 w-6 text-green-400" />
        <h2 className="display-3 scroll-mt-24" ref={headingRef} tabIndex={-1}>
          Request sent
        </h2>
        <p className="body-base">YOLET will reply to arrange a time to talk.</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link href="/">Return home</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => {
              setCurrentStepIndex(0);
              setIsSubmitted(false);
            }}
          >
            Send another request
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleFormSubmit}
      className="border-t border-border pt-8"
      noValidate
    >
      <input
        type="hidden"
        {...form.register("startedAt", { valueAsNumber: true })}
      />

      <div className="hidden">
        <Label htmlFor="companyWebsite">Leave this field blank</Label>
        <Input
          id="companyWebsite"
          autoComplete="off"
          tabIndex={-1}
          {...form.register("honeypot")}
        />
      </div>

      <h2
        key={currentStep.id}
        className="display-3 mb-6 scroll-mt-24"
        ref={headingRef}
        tabIndex={-1}
      >
        Step {currentStepIndex + 1} of {FORM_STEPS.length} · {currentStep.title}
      </h2>

      {currentStep.id === "contact" ? (
        <div className="grid gap-5 md:grid-cols-2">
          <FormField label="First name" htmlFor="firstName" error={errors.firstName?.message}>
            <Input
              {...fieldProps("firstName")}
              autoComplete="given-name"
              placeholder="Abel"
              className={FIELD_SURFACE_CLASS}
              required
              {...form.register("firstName")}
            />
          </FormField>
          <FormField label="Last name" htmlFor="lastName" error={errors.lastName?.message}>
            <Input
              {...fieldProps("lastName")}
              autoComplete="family-name"
              placeholder="Kebede"
              className={FIELD_SURFACE_CLASS}
              required
              {...form.register("lastName")}
            />
          </FormField>
          <FormField label="Email" htmlFor="email" error={errors.email?.message}>
            <Input
              {...fieldProps("email")}
              type="email"
              autoComplete="email"
              placeholder="hello@company.com"
              spellCheck={false}
              className={FIELD_SURFACE_CLASS}
              required
              {...form.register("email")}
            />
          </FormField>
          <FormField label="Phone" htmlFor="phone" error={errors.phone?.message}>
            <Input
              {...fieldProps("phone")}
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="+251912345678"
              className={FIELD_SURFACE_CLASS}
              required
              {...form.register("phone")}
            />
          </FormField>
        </div>
      ) : null}

      {currentStep.id === "company" ? (
        <div className="grid gap-5 md:grid-cols-2">
          <FormField label="Company" htmlFor="company" error={errors.company?.message}>
            <Input
              {...fieldProps("company")}
              autoComplete="organization"
              placeholder="YOLET"
              className={FIELD_SURFACE_CLASS}
              required
              {...form.register("company")}
            />
          </FormField>
          <FormField label="Location" htmlFor="location" error={errors.location?.message}>
            <Input
              {...fieldProps("location")}
              autoComplete="address-level2"
              placeholder="Addis Ababa, Ethiopia"
              className={FIELD_SURFACE_CLASS}
              required
              {...form.register("location")}
            />
          </FormField>
          <FormField label="Industry" htmlFor="industry" error={errors.industry?.message}>
            <Controller
              control={form.control}
              name="industry"
              render={({ field }) => (
                <Select required value={field.value ?? ""} onValueChange={field.onChange}>
                  <SelectTrigger {...fieldProps("industry")} ref={field.ref} className={FIELD_SURFACE_CLASS}>
                    <SelectValue placeholder="Select an industry" />
                  </SelectTrigger>
                  <SelectContent>
                    {INDUSTRY_OPTIONS.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>
          <FormField label="Company size" htmlFor="companySize" error={errors.companySize?.message}>
            <Controller
              control={form.control}
              name="companySize"
              render={({ field }) => (
                <Select required value={field.value ?? ""} onValueChange={field.onChange}>
                  <SelectTrigger {...fieldProps("companySize")} ref={field.ref} className={FIELD_SURFACE_CLASS}>
                    <SelectValue placeholder="Select company size" />
                  </SelectTrigger>
                  <SelectContent>
                    {COMPANY_SIZE_OPTIONS.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>
        </div>
      ) : null}

      {currentStep.id === "project" ? (
        <div className="space-y-6">
          <fieldset className="space-y-2.5">
            <legend id="services-label" className="text-sm font-medium text-white/[0.78]">
              What do you need help with?
            </legend>
            <Controller
              control={form.control}
              name="services"
              render={({ field }) => (
                <RadioGroup
                  {...fieldProps("services")}
                  aria-labelledby="services-label"
                  className="grid gap-x-6 gap-y-1 md:grid-cols-2"
                  disabled={isSubmitting}
                  required
                  value={field.value ?? ""}
                  onValueChange={field.onChange}
                >
                  {SERVICE_OPTIONS.map((option, index) => {
                    const optionId = `service-${index}`;
                    return (
                      <label
                        key={option}
                        htmlFor={optionId}
                        className="flex min-h-11 cursor-pointer items-center gap-3 text-sm leading-6 text-white/75"
                      >
                        <RadioGroupItem
                          {...fieldProps("services")}
                          id={optionId}
                          value={option}
                          ref={(field.value ? field.value === option : index === 0) ? field.ref : undefined}
                          className="shrink-0 data-[state=unchecked]:border-ring focus-visible:ring-primary"
                        />
                        {option}
                      </label>
                    );
                  })}
                </RadioGroup>
              )}
            />
            {errors.services?.message ? (
              <p id="services-error" className="text-sm text-red-400">
                {errors.services.message}
              </p>
            ) : null}
          </fieldset>

          <FormField
            label="Project description"
            htmlFor="projectDescription"
            description="Use 20 to 500 characters."
            error={errors.projectDescription?.message}
          >
            <Textarea
              {...fieldProps("projectDescription", "projectDescription-description")}
              maxLength={500}
              className={FIELD_SURFACE_CLASS}
              disabled={isSubmitting}
              required
              {...form.register("projectDescription")}
            />
          </FormField>
        </div>
      ) : null}

      <div className="mt-8">
        <div role="status" className="sr-only">
          {isSubmitting ? "Sending request" : ""}
        </div>
        <div role="alert">
          {serverError ? <p className="mb-4 text-sm text-red-300">{serverError}</p> : null}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          {currentStepIndex > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isSubmitting}
              onClick={goToPreviousStep}
            >
              <ChevronLeft aria-hidden="true" />
              Back
            </Button>
          ) : null}

          <Button
            type="submit"
            size="lg"
            ref={submitButtonRef}
            aria-disabled={isSubmitting}
            className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            {isLastStep ? (isSubmitting ? "Sending request" : "Send request") : "Continue"}
          </Button>
        </div>
      </div>
    </form>
  );
}
