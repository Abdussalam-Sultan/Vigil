import { zodResolver } from '@hookform/resolvers/zod';
import { OPPORTUNITY_CATEGORIES, OPPORTUNITY_CATEGORY_LABELS } from '@opportunity-agent/shared';
import {
  applicantProfileFormSchema,
  type ApplicantProfileFormValues,
} from '@opportunity-agent/validation';
import { Controller, useForm } from 'react-hook-form';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  FormField,
  Input,
  Textarea,
  useToast,
} from '@/components/ui';

export function ProfilePage() {
  const { pushToast } = useToast();

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ApplicantProfileFormValues>({
    resolver: zodResolver(applicantProfileFormSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      nationality: '',
      countryOfResidence: '',
      institution: '',
      fieldOfStudy: '',
      academicLevel: '',
      gpa: '',
      summary: '',
      preferredCategories: ['scholarship'],
    },
  });

  const onSubmit = (_values: ApplicantProfileFormValues) => {
    pushToast({
      title: 'Profile schema validated locally',
      description:
        'Database persistence (PUT /api/v1/profile via Supabase) is not yet implemented in this foundation milestone.',
      tone: 'warning',
    });
  };

  return (
    <div className="space-y-6">
      <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} noValidate>
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Applicant Profile</CardTitle>
                <CardDescription>
                  Structured profile fields validated with Zod and React Hook Form. Persistence to
                  Supabase will be wired in Milestone 2.
                </CardDescription>
              </div>
              <Badge variant="neutral">Local validation only</Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Full name"
                htmlFor="fullName"
                required
                error={errors.fullName?.message}
              >
                <Input id="fullName" placeholder="As shown on official documents" {...register('fullName')} />
              </FormField>

              <FormField label="Email address" htmlFor="email" required error={errors.email?.message}>
                <Input id="email" type="email" placeholder="you@example.com" {...register('email')} />
              </FormField>

              <FormField label="Phone number" htmlFor="phone" error={errors.phone?.message}>
                <Input id="phone" type="tel" placeholder="+234..." {...register('phone')} />
              </FormField>

              <FormField
                label="Country of residence"
                htmlFor="countryOfResidence"
                required
                error={errors.countryOfResidence?.message}
              >
                <Input
                  id="countryOfResidence"
                  placeholder="e.g. Nigeria"
                  {...register('countryOfResidence')}
                />
              </FormField>

              <FormField
                label="Nationality"
                htmlFor="nationality"
                error={errors.nationality?.message}
              >
                <Input id="nationality" placeholder="e.g. Nigerian" {...register('nationality')} />
              </FormField>

              <FormField
                label="University or institution"
                htmlFor="institution"
                error={errors.institution?.message}
              >
                <Input
                  id="institution"
                  placeholder="Current or most recent institution"
                  {...register('institution')}
                />
              </FormField>

              <FormField
                label="Field of study"
                htmlFor="fieldOfStudy"
                error={errors.fieldOfStudy?.message}
              >
                <Input
                  id="fieldOfStudy"
                  placeholder="e.g. Computer Engineering"
                  {...register('fieldOfStudy')}
                />
              </FormField>

              <FormField
                label="Academic level"
                htmlFor="academicLevel"
                error={errors.academicLevel?.message}
              >
                <Input
                  id="academicLevel"
                  placeholder="e.g. Undergraduate (300 Level)"
                  {...register('academicLevel')}
                />
              </FormField>

              <FormField label="GPA / Class of degree" htmlFor="gpa" error={errors.gpa?.message}>
                <Input id="gpa" placeholder="e.g. 4.42 / 5.00" {...register('gpa')} />
              </FormField>
            </div>

            <FormField
              label="Preferred opportunity types"
              htmlFor="preferredCategories"
              required
              error={errors.preferredCategories?.message}
            >
              <Controller
                name="preferredCategories"
                control={control}
                render={({ field }) => (
                  <div id="preferredCategories" className="grid gap-2.5 pt-1 sm:grid-cols-2 lg:grid-cols-4">
                    {OPPORTUNITY_CATEGORIES.map((category) => {
                      const checked = field.value.includes(category);
                      return (
                        <Checkbox
                          key={category}
                          id={`cat-${category}`}
                          label={OPPORTUNITY_CATEGORY_LABELS[category]}
                          checked={checked}
                          onChange={(event) => {
                            if (event.target.checked) {
                              field.onChange([...field.value, category]);
                            } else {
                              field.onChange(field.value.filter((item) => item !== category));
                            }
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              />
            </FormField>

            <FormField
              label="Background summary"
              htmlFor="summary"
              hint="Key achievements, SIWES/internship interests, or research focus."
              error={errors.summary?.message}
            >
              <Textarea
                id="summary"
                placeholder="Brief factual summary of your academic and technical background"
                {...register('summary')}
              />
            </FormField>
          </CardContent>

          <CardFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                reset();
              }}
            >
              Reset
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              Validate Profile
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
