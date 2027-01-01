import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  createLogger,
  APPLICATION_STATUSES,
  AUTOMATION_WORKFLOW_MODES,
  OPPORTUNITY_CATEGORIES,
} from '@opportunity-agent/shared';
import { localAgentEnvSchema } from '@opportunity-agent/validation';
import { z } from 'zod';
import { PlaywrightWorkflowRunner, type BrowserWorkflowTask } from './runner.js';

const taskSchema = z.object({
  application: z.object({
    id: z.string().min(1),
    profileId: z.string().min(1),
    opportunityId: z.string().min(1),
    status: z.enum(APPLICATION_STATUSES),
    workflowMode: z.enum(AUTOMATION_WORKFLOW_MODES),
    draftApprovedAt: z.string().optional(),
    submissionAuthorizedAt: z.string().optional(),
    submittedAt: z.string().optional(),
    notes: z.string().optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  profile: z
    .object({
      id: z.string().min(1),
      userId: z.string().min(1),
      fullName: z.string(),
      email: z.string(),
      phone: z.string().optional(),
      nationality: z.string().optional(),
      countryOfResidence: z.string().optional(),
      institution: z.string().optional(),
      fieldOfStudy: z.string().optional(),
      academicLevel: z.string().optional(),
      gpa: z.string().optional(),
      graduationYear: z.number().int().optional(),
      summary: z.string().optional(),
      preferredCategories: z.array(z.enum(OPPORTUNITY_CATEGORIES)),
      preferredRegions: z.array(z.string()),
      createdAt: z.string(),
      updatedAt: z.string(),
    })
    .optional(),
  documentPaths: z.record(z.string()).optional(),
  draft: z.object({
    id: z.string().min(1),
    applicationId: z.string().min(1),
    version: z.number().int().positive(),
    statementOfPurpose: z.string().optional(),
    fieldResponses: z.record(z.string()),
    requiredDocuments: z.array(z.string()),
    userApproved: z.boolean(),
    approvedAt: z.string().optional(),
    createdAt: z.string(),
  }),
  approval: z
    .object({
      id: z.string().min(1),
      applicationId: z.string().min(1),
      draftId: z.string().min(1),
      authorizedByUserId: z.string().min(1),
      authorizedAt: z.string(),
      executionChannel: z.enum(AUTOMATION_WORKFLOW_MODES),
    })
    .optional(),
  targetUrl: z.string().url(),
});

async function main(): Promise<void> {
  const parsedEnv = localAgentEnvSchema.safeParse(process.env);
  if (!parsedEnv.success) {
    throw new Error(
      `Invalid local-agent environment configuration: ${JSON.stringify(parsedEnv.error.flatten().fieldErrors)}`,
    );
  }

  const logger = createLogger('local-agent', parsedEnv.data.LOG_LEVEL);
  const [operation, taskFile] = process.argv.slice(2);
  if ((operation !== 'prepare' && operation !== 'submit') || !taskFile) {
    logger.info('Local Playwright agent ready', {
      usage:
        'npm run run --workspace=@opportunity-agent/local-agent -- <prepare|submit> <task.json>',
      submissionPolicy: 'submit requires an approved draft and matching explicit authorisation',
    });
    return;
  }

  const taskFilePath = resolve(taskFile);
  const taskInput: unknown = JSON.parse(await readFile(taskFilePath, 'utf8'));
  const parsedTask = taskSchema.safeParse(taskInput);
  if (!parsedTask.success) {
    throw new Error(`Invalid task file: ${JSON.stringify(parsedTask.error.flatten())}`);
  }

  const task: BrowserWorkflowTask = parsedTask.data;
  const runner = new PlaywrightWorkflowRunner({ headless: parsedEnv.data.LOCAL_AGENT_HEADLESS });
  try {
    const result =
      operation === 'prepare'
        ? await runner.prepareFormSession(task)
        : await runner.executeAuthorizedSubmission(task);
    logger.info('Browser workflow finished', { ...result });
    await runner.waitUntilClosed();
  } finally {
    await runner.close();
  }
}

main().catch((error: unknown) => {
  console.error('Local agent failed:', error);
  process.exitCode = 1;
});
