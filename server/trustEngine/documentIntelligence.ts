import crypto from 'crypto';
import fs from 'fs';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  DocumentClassificationType,
  DocumentIntelligenceFinding,
} from '../../src/types/trustEngine.ts';
import type { OrgDocumentMeta, OrganizationRecord } from '../../src/types/organization.ts';
import type { HospitalDocumentMeta, HospitalRecord } from '../../src/types/hospital.ts';
import type { EmergencyRequest, RequestDocumentMeta } from '../../src/types/blood.ts';
import { getStore, resolvePrivateDocPath } from '../orgStore.ts';
import { getHospitalDocumentBinary, getHospitalStore } from '../hospitalStore.ts';
import { loadStoredRequestDocs, resolvePrivateRequestDocPath } from '../requestStore.ts';

export const TRUST_ENGINE_AI_MODEL = 'gemini-4-hydrogen';

export interface DocumentContextTarget {
  entityType: 'hospital' | 'organization' | 'blood_request';
  entityId: string;
  entityName: string;
  expectedRegistrationNumber?: string;
  expectedCity?: string;
  expectedState?: string;
  declaredCategory: string;
  docMeta: OrgDocumentMeta | HospitalDocumentMeta | RequestDocumentMeta;
}

export interface DocumentIntelligenceAdapter {
  analyzeDocument(params: {
    target: DocumentContextTarget;
    buffer: Buffer | null;
    sha256: string;
    duplicateMatches: DocumentIntelligenceFinding['duplicateMatches'];
    siblingFindings: Array<{ docId: string; extractedInstitutionName?: string; extractedRegistrationNumber?: string }>;
  }): Promise<DocumentIntelligenceFinding>;
}

const VALID_CLASSIFICATIONS: DocumentClassificationType[] = [
  'hospital_registration_certificate',
  'blood_bank_license',
  'organization_registration_certificate',
  'ngo_registration_document',
  'society_registration_document',
  'institutional_authorization_letter',
  'authorized_representative_document',
  'camp_permission_document',
  'blood_bank_affiliation_mou',
  'blood_requisition_slip',
  'other_document',
];

function mapDeclaredCategoryToFallbackClassification(cat: string): DocumentClassificationType {
  switch (cat) {
    case 'hospital_registration':
    case 'clinical_establishment':
      return 'hospital_registration_certificate';
    case 'blood_bank_license':
      return 'blood_bank_license';
    case 'incorporation_certificate':
    case 'org_registration_proof':
      return 'organization_registration_certificate';
    case 'representative_authority':
    case 'authorized_signatory':
    case 'identity_auth':
      return 'institutional_authorization_letter';
    case 'camp_permissions':
      return 'camp_permission_document';
    case 'blood_bank_affiliation':
      return 'blood_bank_affiliation_mou';
    case 'requisition_slip':
    case 'doctor_prescription':
    case 'hospital_letter':
      return 'blood_requisition_slip';
    default:
      return 'other_document';
  }
}

export function findDuplicateDocumentMatches(
  sha256: string,
  excludeEntityId: string
): DocumentIntelligenceFinding['duplicateMatches'] {
  const matches: DocumentIntelligenceFinding['duplicateMatches'] = [];
  if (!sha256) return matches;

  const store = getStore();
  for (const doc of Object.values(store.documentFiles)) {
    if (doc.sha256 === sha256 && doc.orgId !== excludeEntityId) {
      const org = store.organizations.find((o) => o.id === doc.orgId);
      matches.push({
        entityType: 'organization',
        entityId: doc.orgId,
        entityName: org?.officialName || doc.orgId,
        docId: doc.id,
      });
    }
  }

  const hospDocs = getHospitalStore().documentFiles;
  for (const hdoc of Object.values(hospDocs)) {
    if (hdoc.sha256 === sha256 && hdoc.hospitalId !== excludeEntityId) {
      const hosp = getHospitalStore().hospitals.find((h) => h.id === hdoc.hospitalId);
      matches.push({
        entityType: 'hospital',
        entityId: hdoc.hospitalId,
        entityName: hosp?.officialName || hdoc.hospitalId,
        docId: hdoc.id,
      });
    }
  }

  const reqDocs = loadStoredRequestDocs();
  for (const rdoc of Object.values(reqDocs)) {
    if (rdoc.sha256 === sha256 && rdoc.requestId !== excludeEntityId) {
      matches.push({
        entityType: 'blood_request',
        entityId: rdoc.requestId,
        entityName: `Request ${rdoc.requestId}`,
        docId: rdoc.id,
      });
    }
  }

  return matches;
}

function readStoredFileBuffer(
  entityType: 'hospital' | 'organization' | 'blood_request',
  docId: string
): { buffer: Buffer | null; sha256: string } {
  if (entityType === 'hospital') {
    const { buffer, meta } = getHospitalDocumentBinary(docId);
    if (!meta) return { buffer: null, sha256: '' };
    const sha256 =
      meta.sha256 || (buffer ? crypto.createHash('sha256').update(buffer).digest('hex') : '');
    return { buffer, sha256 };
  }
  if (entityType === 'organization') {
    const store = getStore();
    const meta = store.documentFiles[docId];
    if (!meta) return { buffer: null, sha256: '' };
    try {
      const filePath = resolvePrivateDocPath(meta.storedFileName);
      if (fs.existsSync(filePath)) {
        const buffer = fs.readFileSync(filePath);
        const sha256 = meta.sha256 || crypto.createHash('sha256').update(buffer).digest('hex');
        return { buffer, sha256 };
      }
    } catch {
      // ignore path error
    }
    return { buffer: null, sha256: meta.sha256 || '' };
  }

  const reqDocs = loadStoredRequestDocs();
  const rmeta = reqDocs[docId];
  if (!rmeta) return { buffer: null, sha256: '' };
  try {
    const filePath = resolvePrivateRequestDocPath(rmeta.storedFileName);
    if (fs.existsSync(filePath)) {
      const buffer = fs.readFileSync(filePath);
      const sha256 = rmeta.sha256 || crypto.createHash('sha256').update(buffer).digest('hex');
      return { buffer, sha256 };
    }
  } catch {
    // ignore
  }
  return { buffer: null, sha256: rmeta.sha256 || '' };
}

function buildDeterministicStructuralChecks(params: {
  target: DocumentContextTarget;
  buffer: Buffer | null;
  sha256: string;
  duplicateMatches: DocumentIntelligenceFinding['duplicateMatches'];
}): {
  missingInfo: string[];
  alterationSignals: string[];
  findingsSummary: string[];
} {
  const missingInfo: string[] = [];
  const alterationSignals: string[] = [];
  const findingsSummary: string[] = [];

  if (!params.buffer || params.buffer.length === 0) {
    missingInfo.push('Stored document binary is unavailable or unreadable.');
  } else {
    findingsSummary.push(
      `Document binary present (${(params.buffer.length / 1024).toFixed(1)} KB, SHA-256 ${params.sha256.slice(0, 12)}).`
    );
  }

  const doc = params.target.docMeta;
  if ('expiresAt' in doc && doc.expiresAt) {
    const expMs = Date.parse(doc.expiresAt);
    if (Number.isFinite(expMs) && expMs <= Date.now()) {
      alterationSignals.push(`Document expiry date (${doc.expiresAt.slice(0, 10)}) has already passed.`);
      findingsSummary.push(`Expired document detected (expired ${doc.expiresAt.slice(0, 10)}).`);
    } else if (Number.isFinite(expMs)) {
      findingsSummary.push(`Recorded expiry date (${doc.expiresAt.slice(0, 10)}) is currently within validity window.`);
    }
  } else if (
    params.target.declaredCategory === 'blood_bank_license' ||
    params.target.declaredCategory === 'hospital_registration'
  ) {
    missingInfo.push('License/registration expiry date metadata missing.');
  }

  if (doc.scanStatus === 'quarantined') {
    alterationSignals.push('Upload security scanner quarantined or flagged anomalous file markers.');
  }

  if (params.duplicateMatches.length > 0) {
    alterationSignals.push(
      `Cryptographic SHA-256 matches document uploaded by ${params.duplicateMatches.length} other entity/request.`
    );
    findingsSummary.push(
      `Duplicate document alert: SHA-256 matches ${params.duplicateMatches.map((m) => m.entityName).join(', ')}.`
    );
  }

  if (doc.isSamplePrototypeDoc) {
    findingsSummary.push('Tagged as prototype/sample verification artifact (requires real documentary proof in production).');
  }

  return { missingInfo, alterationSignals, findingsSummary };
}

/**
 * Default Gemini-powered Document Intelligence implementation using @google/genai `ai.interactions.create`.
 * Never masks missing keys or upstream outages with synthetic AI results.
 */
export class GeminiDocumentIntelligenceAdapter implements DocumentIntelligenceAdapter {
  async analyzeDocument(params: {
    target: DocumentContextTarget;
    buffer: Buffer | null;
    sha256: string;
    duplicateMatches: DocumentIntelligenceFinding['duplicateMatches'];
    siblingFindings: Array<{ docId: string; extractedInstitutionName?: string; extractedRegistrationNumber?: string }>;
  }): Promise<DocumentIntelligenceFinding> {
    const { target, buffer, sha256, duplicateMatches, siblingFindings } = params;
    const structural = buildDeterministicStructuralChecks({ target, buffer, sha256, duplicateMatches });
    const nowIso = new Date().toISOString();
    const fallbackClassification = mapDeclaredCategoryToFallbackClassification(target.declaredCategory);

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return {
        docId: target.docMeta.id,
        originalName: target.docMeta.originalName,
        declaredCategory: target.declaredCategory,
        sha256Prefix: sha256.slice(0, 12),
        analyzedAt: nowIso,
        aiAvailable: false,
        aiModel: TRUST_ENGINE_AI_MODEL,
        aiError: 'GEMINI_API_KEY is not configured. AI OCR extraction unavailable; deterministic checks preserved.',
        classifiedType: fallbackClassification,
        readabilityStatus: 'unavailable',
        missingInformation: structural.missingInfo,
        crossDocumentInconsistencies: [],
        potentialAlterationIndicators: structural.alterationSignals,
        duplicateMatches,
        findingsSummary: [
          ...structural.findingsSummary,
          'AI OCR unavailable: independent human document inspection required.',
        ],
        advisoryNotice:
          'Extracted document findings are advisory only and never constitute standalone proof of authenticity.',
      };
    }

    if (!buffer || buffer.length === 0) {
      return {
        docId: target.docMeta.id,
        originalName: target.docMeta.originalName,
        declaredCategory: target.declaredCategory,
        sha256Prefix: sha256.slice(0, 12),
        analyzedAt: nowIso,
        aiAvailable: false,
        aiModel: TRUST_ENGINE_AI_MODEL,
        aiError: 'Stored private document binary missing or unreadable.',
        classifiedType: fallbackClassification,
        readabilityStatus: 'unreadable',
        missingInformation: [...structural.missingInfo, 'Document file bytes unavailable for OCR.'],
        crossDocumentInconsistencies: [],
        potentialAlterationIndicators: structural.alterationSignals,
        duplicateMatches,
        findingsSummary: structural.findingsSummary,
        advisoryNotice:
          'Extracted document findings are advisory only and never constitute standalone proof of authenticity.',
      };
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const base64Data = buffer.toString('base64');
      const mimeType = target.docMeta.mimeType || 'application/pdf';
      const mediaPart =
        mimeType === 'application/pdf'
          ? ({ type: 'document', mime_type: 'application/pdf', data: base64Data } as const)
          : ({ type: 'image', mime_type: mimeType, data: base64Data } as const);

      // Privacy minimization: for blood requests do NOT ask Gemini to extract patient private identifiers
      const promptText =
        target.entityType === 'blood_request'
          ? `Analyze this hospital requisition or clinical authorization attachment for administrative consistency ONLY.
NEVER output or infer a patient medical diagnosis, treatment prescription, or personal medical history.
Compare against declared application metadata:
- Declared Hospital: ${target.entityName} (${target.expectedCity || 'Unknown'}, ${target.expectedState || ''})
- Declared Reference: ${target.expectedRegistrationNumber || 'None'}
- Declared Category: ${target.declaredCategory}
- File Name: ${target.docMeta.originalName}
Extract structured institution/reference fields, readability, missing fields, inconsistencies, and alteration indicators.`
          : `Perform OCR and structured compliance document intelligence on this uploaded institutional document.
Compare extracted values against the application metadata:
- Declared Institution Name: ${target.entityName}
- Declared Registration / License Number: ${target.expectedRegistrationNumber || 'Not provided'}
- Declared City / State: ${target.expectedCity || ''}, ${target.expectedState || ''}
- Declared Document Category: ${target.declaredCategory}
- Sibling Document Extractions: ${JSON.stringify(siblingFindings)}

Extract:
- classifiedType (one of: ${VALID_CLASSIFICATIONS.join(', ')})
- extractedInstitutionName, extractedRegistrationNumber, extractedAddress, extractedIssueDate, extractedExpiryDate
- ocrExcerpt (short factual text excerpt under 240 chars)
- readabilityStatus ('clear' | 'partial' | 'unreadable')
- missingInformation[], crossDocumentInconsistencies[], potentialAlterationIndicators[], findingsSummary[]
IMPORTANT: Never claim 100% accuracy and never treat extracted text alone as proof of legal authenticity.`;

      const schema = {
        type: Type.OBJECT,
        properties: {
          classifiedType: { type: Type.STRING },
          extractedInstitutionName: { type: Type.STRING },
          extractedRegistrationNumber: { type: Type.STRING },
          extractedAddress: { type: Type.STRING },
          extractedIssueDate: { type: Type.STRING },
          extractedExpiryDate: { type: Type.STRING },
          ocrExcerpt: { type: Type.STRING },
          readabilityStatus: { type: Type.STRING },
          missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
          crossDocumentInconsistencies: { type: Type.ARRAY, items: { type: Type.STRING } },
          potentialAlterationIndicators: { type: Type.ARRAY, items: { type: Type.STRING } },
          findingsSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['classifiedType', 'readabilityStatus', 'findingsSummary'],
      };

      const interaction = await ai.interactions.create({
        model: TRUST_ENGINE_AI_MODEL,
        store: false,
        system_instruction:
          'You are Give Beat Document Intelligence. Extract factual fields from uploaded institutional compliance documents and identify inconsistencies or readability problems. Never claim 100% certainty, never auto-approve applications, and never give medical diagnoses.',
        input: [mediaPart, { type: 'text', text: promptText }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const interactionOutputs = (
        interaction as unknown as { outputs?: Array<{ type?: string; text?: string }> }
      ).outputs;
      const textOutput =
        interactionOutputs?.find((o) => o.type === 'text' && typeof o.text === 'string')?.text || '{}';
      const parsed = JSON.parse(textOutput.trim()) as Record<string, unknown>;

      const classifiedType = VALID_CLASSIFICATIONS.includes(parsed.classifiedType as DocumentClassificationType)
        ? (parsed.classifiedType as DocumentClassificationType)
        : fallbackClassification;

      const readability =
        parsed.readabilityStatus === 'clear' ||
        parsed.readabilityStatus === 'partial' ||
        parsed.readabilityStatus === 'unreadable'
          ? parsed.readabilityStatus
          : 'partial';

      const crossInconsistencies = Array.isArray(parsed.crossDocumentInconsistencies)
        ? parsed.crossDocumentInconsistencies.map(String)
        : [];

      // Deterministic name/reg mismatch check against extracted fields
      const extractedInst = typeof parsed.extractedInstitutionName === 'string' ? parsed.extractedInstitutionName.trim() : '';
      const extractedReg = typeof parsed.extractedRegistrationNumber === 'string' ? parsed.extractedRegistrationNumber.trim() : '';
      if (
        extractedInst &&
        target.entityName &&
        !extractedInst.toLowerCase().includes(target.entityName.toLowerCase().split(' ')[0]) &&
        !target.entityName.toLowerCase().includes(extractedInst.toLowerCase().split(' ')[0])
      ) {
        crossInconsistencies.push(
          `Extracted institution "${extractedInst}" diverges from application entity "${target.entityName}".`
        );
      }
      if (
        extractedReg &&
        target.expectedRegistrationNumber &&
        extractedReg.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() !==
          target.expectedRegistrationNumber.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
      ) {
        crossInconsistencies.push(
          `Extracted registration "${extractedReg}" differs from stated registration "${target.expectedRegistrationNumber}".`
        );
      }

      const aiMissing = Array.isArray(parsed.missingInformation) ? parsed.missingInformation.map(String) : [];
      const aiAlterations = Array.isArray(parsed.potentialAlterationIndicators)
        ? parsed.potentialAlterationIndicators.map(String)
        : [];
      const aiSummary = Array.isArray(parsed.findingsSummary) ? parsed.findingsSummary.map(String) : [];

      return {
        docId: target.docMeta.id,
        originalName: target.docMeta.originalName,
        declaredCategory: target.declaredCategory,
        sha256Prefix: sha256.slice(0, 12),
        analyzedAt: nowIso,
        aiAvailable: true,
        aiModel: TRUST_ENGINE_AI_MODEL,
        classifiedType,
        extractedInstitutionName: extractedInst || undefined,
        extractedRegistrationNumber: extractedReg || undefined,
        extractedAddress: typeof parsed.extractedAddress === 'string' ? parsed.extractedAddress : undefined,
        extractedIssueDate: typeof parsed.extractedIssueDate === 'string' ? parsed.extractedIssueDate : undefined,
        extractedExpiryDate: typeof parsed.extractedExpiryDate === 'string' ? parsed.extractedExpiryDate : undefined,
        ocrExcerpt: typeof parsed.ocrExcerpt === 'string' ? parsed.ocrExcerpt.slice(0, 240) : undefined,
        readabilityStatus: readability,
        missingInformation: Array.from(new Set([...structural.missingInfo, ...aiMissing])),
        crossDocumentInconsistencies: Array.from(new Set(crossInconsistencies)),
        potentialAlterationIndicators: Array.from(new Set([...structural.alterationSignals, ...aiAlterations])),
        duplicateMatches,
        findingsSummary: [
          ...structural.findingsSummary,
          ...aiSummary,
          'Independent institutional verification still required — AI output is advisory only.',
        ],
        advisoryNotice:
          'Extracted document findings are advisory only and never constitute standalone proof of authenticity.',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini OCR processing error.';
      return {
        docId: target.docMeta.id,
        originalName: target.docMeta.originalName,
        declaredCategory: target.declaredCategory,
        sha256Prefix: sha256.slice(0, 12),
        analyzedAt: nowIso,
        aiAvailable: false,
        aiModel: TRUST_ENGINE_AI_MODEL,
        aiError: msg,
        classifiedType: fallbackClassification,
        readabilityStatus: 'unavailable',
        missingInformation: structural.missingInfo,
        crossDocumentInconsistencies: [],
        potentialAlterationIndicators: structural.alterationSignals,
        duplicateMatches,
        findingsSummary: [
          ...structural.findingsSummary,
          `AI OCR failure (${msg}): preserved pending state for retry or human inspection.`,
        ],
        advisoryNotice:
          'Extracted document findings are advisory only and never constitute standalone proof of authenticity.',
      };
    }
  }
}

let activeDocAdapter: DocumentIntelligenceAdapter = new GeminiDocumentIntelligenceAdapter();

export function setDocumentIntelligenceAdapterForTest(adapter: DocumentIntelligenceAdapter | null): void {
  activeDocAdapter = adapter || new GeminiDocumentIntelligenceAdapter();
}

export async function analyzeOrganizationDocuments(
  org: OrganizationRecord,
  options?: { runAi?: boolean }
): Promise<DocumentIntelligenceFinding[]> {
  const findings: DocumentIntelligenceFinding[] = [];
  const runAi = options?.runAi !== false;

  for (const docMeta of org.documents || []) {
    const { buffer, sha256 } = readStoredFileBuffer('organization', docMeta.id);
    const duplicateMatches = findDuplicateDocumentMatches(sha256, org.id);

    if (!runAi) {
      const structural = buildDeterministicStructuralChecks({
        target: {
          entityType: 'organization',
          entityId: org.id,
          entityName: org.officialName,
          expectedRegistrationNumber: org.registrationNumber,
          expectedCity: org.city,
          expectedState: org.state,
          declaredCategory: docMeta.category,
          docMeta,
        },
        buffer,
        sha256,
        duplicateMatches,
      });
      findings.push({
        docId: docMeta.id,
        originalName: docMeta.originalName,
        declaredCategory: docMeta.category,
        sha256Prefix: sha256.slice(0, 12),
        analyzedAt: new Date().toISOString(),
        aiAvailable: false,
        aiModel: TRUST_ENGINE_AI_MODEL,
        aiError: 'AI OCR check not invoked for this quick pass.',
        classifiedType: mapDeclaredCategoryToFallbackClassification(docMeta.category),
        readabilityStatus: buffer && buffer.length > 0 ? 'partial' : 'unreadable',
        missingInformation: structural.missingInfo,
        crossDocumentInconsistencies: [],
        potentialAlterationIndicators: structural.alterationSignals,
        duplicateMatches,
        findingsSummary: structural.findingsSummary,
        advisoryNotice:
          'Extracted document findings are advisory only and never constitute standalone proof of authenticity.',
      });
      continue;
    }

    const finding = await activeDocAdapter.analyzeDocument({
      target: {
        entityType: 'organization',
        entityId: org.id,
        entityName: org.officialName,
        expectedRegistrationNumber: org.registrationNumber,
        expectedCity: org.city,
        expectedState: org.state,
        declaredCategory: docMeta.category,
        docMeta,
      },
      buffer,
      sha256,
      duplicateMatches,
      siblingFindings: findings.map((f) => ({
        docId: f.docId,
        extractedInstitutionName: f.extractedInstitutionName,
        extractedRegistrationNumber: f.extractedRegistrationNumber,
      })),
    });
    findings.push(finding);
  }

  return findings;
}

export async function analyzeHospitalDocuments(
  hospital: HospitalRecord,
  options?: { runAi?: boolean }
): Promise<DocumentIntelligenceFinding[]> {
  const findings: DocumentIntelligenceFinding[] = [];
  const runAi = options?.runAi !== false;

  for (const docMeta of hospital.documents || []) {
    const { buffer, sha256 } = readStoredFileBuffer('hospital', docMeta.id);
    const duplicateMatches = findDuplicateDocumentMatches(sha256, hospital.id);

    if (!runAi) {
      const structural = buildDeterministicStructuralChecks({
        target: {
          entityType: 'hospital',
          entityId: hospital.id,
          entityName: hospital.officialName,
          expectedRegistrationNumber: hospital.bloodBankLicenseNumber || hospital.registrationNumber,
          expectedCity: hospital.city,
          expectedState: hospital.state,
          declaredCategory: docMeta.category,
          docMeta,
        },
        buffer,
        sha256,
        duplicateMatches,
      });
      findings.push({
        docId: docMeta.id,
        originalName: docMeta.originalName,
        declaredCategory: docMeta.category,
        sha256Prefix: sha256.slice(0, 12),
        analyzedAt: new Date().toISOString(),
        aiAvailable: false,
        aiModel: TRUST_ENGINE_AI_MODEL,
        aiError: 'AI OCR check not invoked for this quick pass.',
        classifiedType: mapDeclaredCategoryToFallbackClassification(docMeta.category),
        readabilityStatus: buffer && buffer.length > 0 ? 'partial' : 'unreadable',
        missingInformation: structural.missingInfo,
        crossDocumentInconsistencies: [],
        potentialAlterationIndicators: structural.alterationSignals,
        duplicateMatches,
        findingsSummary: structural.findingsSummary,
        advisoryNotice:
          'Extracted document findings are advisory only and never constitute standalone proof of authenticity.',
      });
      continue;
    }

    const finding = await activeDocAdapter.analyzeDocument({
      target: {
        entityType: 'hospital',
        entityId: hospital.id,
        entityName: hospital.officialName,
        expectedRegistrationNumber: hospital.bloodBankLicenseNumber || hospital.registrationNumber,
        expectedCity: hospital.city,
        expectedState: hospital.state,
        declaredCategory: docMeta.category,
        docMeta,
      },
      buffer,
      sha256,
      duplicateMatches,
      siblingFindings: findings.map((f) => ({
        docId: f.docId,
        extractedInstitutionName: f.extractedInstitutionName,
        extractedRegistrationNumber: f.extractedRegistrationNumber,
      })),
    });
    findings.push(finding);
  }

  return findings;
}

export async function analyzeRequestDocuments(
  request: EmergencyRequest,
  options?: { runAi?: boolean }
): Promise<DocumentIntelligenceFinding[]> {
  const findings: DocumentIntelligenceFinding[] = [];
  const runAi = options?.runAi !== false;

  for (const docMeta of request.documents || []) {
    const { buffer, sha256 } = readStoredFileBuffer('blood_request', docMeta.id);
    const duplicateMatches = findDuplicateDocumentMatches(sha256, request.id);

    if (!runAi) {
      const structural = buildDeterministicStructuralChecks({
        target: {
          entityType: 'blood_request',
          entityId: request.id,
          entityName: request.hospitalName,
          expectedRegistrationNumber: request.requisitionRef,
          expectedCity: request.city,
          expectedState: request.state,
          declaredCategory: docMeta.category,
          docMeta,
        },
        buffer,
        sha256,
        duplicateMatches,
      });
      findings.push({
        docId: docMeta.id,
        originalName: docMeta.originalName,
        declaredCategory: docMeta.category,
        sha256Prefix: sha256.slice(0, 12),
        analyzedAt: new Date().toISOString(),
        aiAvailable: false,
        aiModel: TRUST_ENGINE_AI_MODEL,
        classifiedType: mapDeclaredCategoryToFallbackClassification(docMeta.category),
        readabilityStatus: buffer && buffer.length > 0 ? 'partial' : 'unreadable',
        missingInformation: structural.missingInfo,
        crossDocumentInconsistencies: [],
        potentialAlterationIndicators: structural.alterationSignals,
        duplicateMatches,
        findingsSummary: structural.findingsSummary,
        advisoryNotice:
          'Extracted document findings are advisory only and never constitute standalone proof of authenticity.',
      });
      continue;
    }

    const finding = await activeDocAdapter.analyzeDocument({
      target: {
        entityType: 'blood_request',
        entityId: request.id,
        entityName: request.hospitalName,
        expectedRegistrationNumber: request.requisitionRef,
        expectedCity: request.city,
        expectedState: request.state,
        declaredCategory: docMeta.category,
        docMeta,
      },
      buffer,
      sha256,
      duplicateMatches,
      siblingFindings: findings.map((f) => ({
        docId: f.docId,
        extractedInstitutionName: f.extractedInstitutionName,
        extractedRegistrationNumber: f.extractedRegistrationNumber,
      })),
    });
    findings.push(finding);
  }

  return findings;
}
