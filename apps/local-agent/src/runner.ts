import { chromium, type Browser, type Page } from 'playwright';
import { access } from 'node:fs/promises';
import {
  AppError,
  ERROR_CODES,
  type ApplicantProfile,
  type ApplicationDraft,
  type ApplicationRecord,
  type ErrorCode,
  type SubmissionApproval,
} from '@opportunity-agent/shared';

export interface BrowserWorkflowTask {
  application: ApplicationRecord;
  draft: ApplicationDraft;
  profile?: ApplicantProfile;
  documentPaths?: Record<string, string>;
  approval?: SubmissionApproval;
  targetUrl: string;
}

export interface BrowserWorkflowResult {
  status: 'ready_for_review' | 'submitted' | 'submission_attempted' | 'blocked';
  finalUrl: string;
  pagesVisited: number;
  filledFields: string[];
  missingRequiredFields: string[];
  message: string;
}

export interface BrowserWorkflowRunner {
  readonly engineName: string;
  prepareFormSession(task: BrowserWorkflowTask): Promise<BrowserWorkflowResult>;
  executeAuthorizedSubmission(task: BrowserWorkflowTask): Promise<BrowserWorkflowResult>;
}

interface RunnerOptions {
  headless?: boolean;
  navigationTimeoutMs?: number;
  maxPages?: number;
}

const APPLICATION_ACTION =
  /\b(apply|start|begin)\b.{0,30}\b(application|online|now)\b|\b(application|apply)\s+(form|now|online)\b/i;
const NEXT_ACTION = /\b(next|continue|save and continue|review application|proceed)\b/i;
const SUBMIT_ACTION = /\b(submit|send|finish and submit|complete application)\b/i;
const CAPTCHA_MARKERS = ['captcha', 'recaptcha', 'hcaptcha'];
const CONFIRMATION_MARKERS = [
  'application submitted',
  'successfully submitted',
  'thank you for applying',
  'submission received',
  'your application has been received',
];
const MAX_PAGES = 12;

function workflowError(message: string, code: ErrorCode = ERROR_CODES.VALIDATION_ERROR): AppError {
  return new AppError({ code, statusCode: code === ERROR_CODES.FORBIDDEN ? 403 : 400, message });
}

function validateTargetUrl(targetUrl: string): URL {
  let url: URL;
  try {
    url = new URL(targetUrl);
  } catch {
    throw workflowError('The application target URL is invalid.');
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw workflowError('The application target URL must use HTTP or HTTPS.');
  }

  return url;
}

function authorizationError(message: string): AppError {
  return workflowError(message, ERROR_CODES.FORBIDDEN);
}

function validateDraftApproval(task: BrowserWorkflowTask): void {
  if (!task.draft.userApproved) {
    throw authorizationError('The application draft must be approved before browser preparation.');
  }
}

function validateSubmissionAuthorization(task: BrowserWorkflowTask): void {
  validateDraftApproval(task);
  const approval = task.approval;
  if (
    !approval ||
    !approval.authorizedByUserId ||
    !approval.authorizedAt ||
    approval.applicationId !== task.application.id ||
    approval.draftId !== task.draft.id ||
    task.draft.applicationId !== task.application.id ||
    !task.application.submissionAuthorizedAt ||
    task.application.status !== 'awaiting_submission_auth' ||
    approval.executionChannel !== 'local_playwright'
  ) {
    throw authorizationError(
      'Final submission requires a matching, unused user authorisation for this approved draft and the local browser channel.',
    );
  }
}

async function findField(
  page: Page,
  key: string,
): Promise<ReturnType<Page['locator']> | undefined> {
  const selectors = [
    () => page.getByLabel(key, { exact: false }),
    () => page.getByPlaceholder(key, { exact: false }),
    () => page.getByRole('textbox', { name: key, exact: false }),
    () => page.locator(`[name=${JSON.stringify(key)}]`),
    () => page.locator(`[id=${JSON.stringify(key)}]`),
  ];

  for (const createLocator of selectors) {
    const locator = createLocator().filter({ visible: true }).first();
    if (await locator.count()) {
      return locator;
    }
  }
  return undefined;
}

async function setControlValue(
  control: ReturnType<Page['locator']>,
  value: string,
): Promise<boolean> {
  const type = (await control.getAttribute('type'))?.toLowerCase();
  const tagName = await control.evaluate((element) => element.tagName.toLowerCase());

  if (tagName === 'select') {
    try {
      await control.selectOption({ label: value });
    } catch {
      await control.selectOption(value);
    }
    return true;
  }

  if (type === 'checkbox') {
    if (/^(true|yes|1|on)$/i.test(value.trim())) {
      await control.check();
    } else if (/^(false|no|0|off)$/i.test(value.trim())) {
      await control.uncheck();
    } else {
      return false;
    }
    return true;
  }

  if (type === 'radio') {
    const radio = control.locator(`xpath=..`).getByLabel(value, { exact: false }).first();
    if (!(await radio.count())) {
      return false;
    }
    await radio.check();
    return true;
  }

  await control.fill(value);
  return true;
}

async function fillKnownResponses(
  page: Page,
  draft: ApplicationDraft,
  profile?: ApplicantProfile,
  documentPaths: Record<string, string> = {},
): Promise<{ filledFields: string[]; missingRequiredFields: string[] }> {
  const answers: Record<string, string> = { ...draft.fieldResponses };
  if (profile) {
    const nameParts = profile.fullName.trim().split(/\s+/);
    const profileAnswers: Record<string, string | undefined> = {
      'full name': profile.fullName,
      'applicant full name': profile.fullName,
      'first name': nameParts[0],
      'last name': nameParts.length > 1 ? nameParts.slice(1).join(' ') : undefined,
      email: profile.email,
      'email address': profile.email,
      phone: profile.phone,
      'phone number': profile.phone,
      mobile: profile.phone,
      nationality: profile.nationality,
      'country of residence': profile.countryOfResidence,
      institution: profile.institution,
      university: profile.institution,
      'field of study': profile.fieldOfStudy,
      major: profile.fieldOfStudy,
      'academic level': profile.academicLevel,
      gpa: profile.gpa,
      cgpa: profile.gpa,
      'graduation year': profile.graduationYear?.toString(),
      'about you': profile.summary,
    };
    for (const [key, value] of Object.entries(profileAnswers)) {
      if (value && !Object.keys(answers).some((answerKey) => answerKey.toLowerCase() === key)) {
        answers[key] = value;
      }
    }
  }
  if (draft.statementOfPurpose?.trim()) {
    const purposeKey = Object.keys(answers).find((key) =>
      /statement|personal essay|motivation|cover letter/i.test(key),
    );
    if (purposeKey) {
      answers[purposeKey] = draft.statementOfPurpose;
    } else {
      answers['statement of purpose'] = draft.statementOfPurpose;
    }
  }

  const filledFields: string[] = [];
  for (const [key, value] of Object.entries(answers)) {
    if (!value.trim()) {
      continue;
    }
    const control = await findField(page, key);
    if (control && (await setControlValue(control, value))) {
      filledFields.push(key);
    }
  }

  for (const [label, path] of Object.entries(documentPaths)) {
    const control = await findField(page, label);
    if (control && (await control.getAttribute('type')) === 'file') {
      await access(path);
      await control.setInputFiles(path);
      filledFields.push(label);
    }
  }

  const missingRequiredFields: string[] = [];
  const requiredControls = page
    .locator(
      'input:required:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea:required, select:required',
    )
    .filter({ visible: true });
  const requiredCount = await requiredControls.count();
  for (let index = 0; index < requiredCount; index += 1) {
    const control = requiredControls.nth(index);
    const type = (await control.getAttribute('type'))?.toLowerCase();
    const tagName = await control.evaluate((element) => element.tagName.toLowerCase());
    const radioGroup = type === 'radio' ? await control.getAttribute('name') : null;
    const value =
      type === 'radio' && radioGroup
        ? (await page
            .locator(`input[type="radio"][name=${JSON.stringify(radioGroup)}]:checked`)
            .count())
          ? 'checked'
          : ''
        : type === 'checkbox' || type === 'radio'
          ? (await control.isChecked())
            ? 'checked'
            : ''
          : tagName === 'select'
            ? await control.inputValue()
            : await control.inputValue();
    if (value) {
      continue;
    }

    const label =
      (await control.getAttribute('aria-label')) ||
      (await control.getAttribute('name')) ||
      (await control.getAttribute('placeholder')) ||
      (await control.getAttribute('id')) ||
      `required field ${String(index + 1)}`;
    missingRequiredFields.push(label);
  }

  return { filledFields, missingRequiredFields };
}

async function firstAction(
  page: Page,
  role: 'link' | 'button',
  pattern: RegExp,
): Promise<ReturnType<Page['getByRole']> | undefined> {
  const locator = page.getByRole(role, { name: pattern }).first();
  return (await locator.count()) ? locator : undefined;
}

async function pageHasCaptcha(page: Page): Promise<boolean> {
  const frames = await page.locator('iframe').evaluateAll((elements) =>
    elements.some((element) => {
      const source = element.getAttribute('src') ?? '';
      const title = element.getAttribute('title') ?? '';
      return `${source} ${title}`.toLowerCase().includes('captcha');
    }),
  );
  if (frames) {
    return true;
  }
  const markup = (
    await page
      .locator('body')
      .innerText()
      .catch(() => '')
  ).toLowerCase();
  return CAPTCHA_MARKERS.some((marker) => markup.includes(marker));
}

async function pageIdentity(page: Page): Promise<string> {
  const title = await page.title().catch(() => '');
  const controls = await page
    .locator('input:not([type="hidden"]), textarea, select, button, a')
    .evaluateAll((elements) =>
      elements
        .map((element) => {
          return (
            element.textContent ||
            element.getAttribute('aria-label') ||
            element.getAttribute('name') ||
            ''
          )
            .trim()
            .slice(0, 60);
        })
        .join('|'),
    )
    .catch(() => '');
  return `${page.url()}|${title}|${controls}`;
}

async function waitForPageChange(page: Page, previousUrl: string): Promise<void> {
  await Promise.race([
    page.waitForLoadState('domcontentloaded').catch(() => undefined),
    page.waitForTimeout(900),
  ]);
  if (page.url() === previousUrl) {
    await page.waitForTimeout(350);
  }
}

function isConfirmationPage(text: string): boolean {
  const lower = text.toLowerCase();
  return CONFIRMATION_MARKERS.some((marker) => lower.includes(marker));
}

/**
 * Navigates informational landing pages, fills only answers present in the
 * approved draft, and never submits during preparation.
 */
export class PlaywrightWorkflowRunner implements BrowserWorkflowRunner {
  public readonly engineName = 'playwright';
  private readonly headless: boolean;
  private readonly navigationTimeoutMs: number;
  private readonly maxPages: number;
  private browser?: Browser;
  private page?: Page;
  private activeApplicationId?: string;

  constructor(options: RunnerOptions = {}) {
    this.headless = options.headless ?? false;
    this.navigationTimeoutMs = options.navigationTimeoutMs ?? 30_000;
    this.maxPages = options.maxPages ?? MAX_PAGES;
  }

  public async prepareFormSession(task: BrowserWorkflowTask): Promise<BrowserWorkflowResult> {
    validateDraftApproval(task);
    return this.runWorkflow(task, false);
  }

  public async executeAuthorizedSubmission(
    task: BrowserWorkflowTask,
  ): Promise<BrowserWorkflowResult> {
    validateSubmissionAuthorization(task);
    return this.runWorkflow(task, true);
  }

  public async waitUntilClosed(): Promise<void> {
    if (this.browser?.isConnected()) {
      await new Promise<void>((resolve) =>
        this.browser?.once('disconnected', () => {
          resolve();
        }),
      );
    }
  }

  public async close(): Promise<void> {
    await this.browser?.close();
    this.browser = undefined;
    this.page = undefined;
    this.activeApplicationId = undefined;
  }

  private async openPage(task: BrowserWorkflowTask): Promise<Page> {
    if (
      this.browser?.isConnected() &&
      this.page &&
      this.activeApplicationId === task.application.id
    ) {
      return this.page;
    }

    await this.close();
    this.browser = await chromium.launch({ headless: this.headless });
    const context = await this.browser.newContext();
    this.page = await context.newPage();
    this.page.setDefaultNavigationTimeout(this.navigationTimeoutMs);
    this.page.setDefaultTimeout(8_000);
    this.activeApplicationId = task.application.id;
    await this.page.goto(validateTargetUrl(task.targetUrl).toString(), {
      waitUntil: 'domcontentloaded',
    });
    return this.page;
  }

  private async runWorkflow(
    task: BrowserWorkflowTask,
    submit: boolean,
  ): Promise<BrowserWorkflowResult> {
    validateTargetUrl(task.targetUrl);
    const page = await this.openPage(task);
    const visited = new Set<string>();
    const filledFields = new Set<string>();
    let pagesVisited = 0;
    let missingRequiredFields: string[] = [];

    for (let step = 0; step < this.maxPages; step += 1) {
      pagesVisited += 1;
      const identity = await pageIdentity(page);
      if (visited.has(identity)) {
        return this.result(
          'blocked',
          page,
          pagesVisited,
          filledFields,
          missingRequiredFields,
          'The portal returned to a page already visited; stopped to avoid a navigation loop.',
        );
      }
      visited.add(identity);

      if (await pageHasCaptcha(page)) {
        return this.result(
          'blocked',
          page,
          pagesVisited,
          filledFields,
          missingRequiredFields,
          'The portal requires a CAPTCHA or bot check. Complete it in the open browser, then rerun the workflow.',
        );
      }

      const pageText = await page
        .locator('body')
        .innerText()
        .catch(() => '');
      if (submit && isConfirmationPage(pageText)) {
        return this.result(
          'submitted',
          page,
          pagesVisited,
          filledFields,
          missingRequiredFields,
          'The portal displayed an application submission confirmation.',
        );
      }

      const filled = await fillKnownResponses(page, task.draft, task.profile, task.documentPaths);
      filled.filledFields.forEach((field) => filledFields.add(field));
      missingRequiredFields = filled.missingRequiredFields;

      if (missingRequiredFields.length) {
        return this.result(
          'blocked',
          page,
          pagesVisited,
          filledFields,
          missingRequiredFields,
          'Some required fields have no matching answer in the approved draft; no values were invented.',
        );
      }

      if (submit) {
        const submitButton = await firstAction(page, 'button', SUBMIT_ACTION);
        if (submitButton) {
          await submitButton.click();
          await waitForPageChange(page, page.url());
          const finalText = await page
            .locator('body')
            .innerText()
            .catch(() => '');
          if (isConfirmationPage(finalText)) {
            return this.result(
              'submitted',
              page,
              pagesVisited,
              filledFields,
              missingRequiredFields,
              'The portal displayed an application submission confirmation.',
            );
          }
          return this.result(
            'submission_attempted',
            page,
            pagesVisited,
            filledFields,
            missingRequiredFields,
            'The final submit action was activated, but the portal did not show a recognizable confirmation. Verify the application status in the open browser.',
          );
        }
      }

      const hasFormControls =
        (await page
          .locator('input:not([type="hidden"]):visible, textarea:visible, select:visible')
          .count()) > 0;
      if (!hasFormControls) {
        const applyLink = await firstAction(page, 'link', APPLICATION_ACTION);
        const applyButton = applyLink ?? (await firstAction(page, 'button', APPLICATION_ACTION));
        if (applyButton) {
          const previousUrl = page.url();
          await applyButton.click();
          await waitForPageChange(page, previousUrl);
          continue;
        }
      }

      const next = await firstAction(page, 'button', NEXT_ACTION);
      if (next) {
        const previousUrl = page.url();
        await next.click();
        await waitForPageChange(page, previousUrl);
        continue;
      }

      if (!submit) {
        return this.result(
          'ready_for_review',
          page,
          pagesVisited,
          filledFields,
          missingRequiredFields,
          'Application form reached and matching draft answers filled. Review the open browser before authorizing final submission.',
        );
      }

      return this.result(
        'blocked',
        page,
        pagesVisited,
        filledFields,
        missingRequiredFields,
        'No unambiguous final submit button was found. The browser remains open for review; no submission was made.',
      );
    }

    return this.result(
      'blocked',
      page,
      pagesVisited,
      filledFields,
      missingRequiredFields,
      `Stopped after reaching the ${String(this.maxPages)}-page navigation limit.`,
    );
  }

  private result(
    status: BrowserWorkflowResult['status'],
    page: Page,
    pagesVisited: number,
    filledFields: Set<string>,
    missingRequiredFields: string[],
    message: string,
  ): BrowserWorkflowResult {
    return {
      status,
      finalUrl: page.url(),
      pagesVisited,
      filledFields: [...filledFields],
      missingRequiredFields,
      message,
    };
  }
}
