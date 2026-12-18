import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  AlertTriangle,
  PlusCircle,
  ShieldCheck,
  Lock,
  Clock,
  Upload,
  FilePlus2,
  Building2,
} from 'lucide-react';
import { useBlood } from '../context/BloodContext';
import {
  BloodType,
  BloodComponent,
  UrgencyLevel,
  EmergencyRequest,
  RequestDocCategory,
} from '../types/blood';
import { INDIAN_HOSPITALS } from '../utils/geo';
import { LocationSelectionValue, LocationSelector } from './LocationSelector';
import { formatDateTimeIST, validateIndianPinCode, validatePhoneForCountry } from '../utils/indiaFormat';
import {
  ApprovedHospitalSummary,
  createAuthenticatedRequestApi,
  fetchApprovedHospitalsApi,
  uploadRequestDocApi,
} from '../services/requestVerificationApi';
import { fetchHospitalDashboardApi } from '../services/hospitalApi';
import { HospitalRecord } from '../types/hospital';

interface CreateRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionToken?: string | null;
  userRole?: string;
  displayName?: string;
  onSuccess?: (request: EmergencyRequest) => void;
}

export const CreateRequestModal: React.FC<CreateRequestModalProps> = ({
  isOpen,
  onClose,
  sessionToken,
  userRole,
  displayName,
  onSuccess,
}) => {
  const { upsertRequest, refreshRequests, dataMode } = useBlood();

  const defaultHospital = INDIAN_HOSPITALS[0];

  const [approvedHospitals, setApprovedHospitals] = useState<ApprovedHospitalSummary[]>([]);
  const [myApprovedHospitals, setMyApprovedHospitals] = useState<HospitalRecord[]>([]);

  const [patientName, setPatientName] = useState('');
  const [requesterName, setRequesterName] = useState(displayName || '');
  const [requesterRelation, setRequesterRelation] = useState<
    NonNullable<EmergencyRequest['requesterRelation']>
  >(userRole === 'HOSPITAL' ? 'Hospital Coordinator' : 'Family Member');
  const [department, setDepartment] = useState('Emergency & Trauma');
  const [bloodTypeNeeded, setBloodTypeNeeded] = useState<BloodType>('O-');
  const [componentNeeded, setComponentNeeded] = useState<BloodComponent>('Whole Blood');
  const [unitsNeeded, setUnitsNeeded] = useState<number>(2);
  const [urgency, setUrgency] = useState<UrgencyLevel>('Critical');
  const [selectedHospitalKey, setSelectedHospitalKey] = useState<string>('org-seed-victoria-hosp');
  const [customHospitalName, setCustomHospitalName] = useState('');
  const [hospitalLocation, setHospitalLocation] = useState<LocationSelectionValue>({
    country: 'India',
    state: defaultHospital.state,
    district: defaultHospital.district,
    city: defaultHospital.city,
    locality: defaultHospital.area,
    pinCode: defaultHospital.pinCode,
    latitude: defaultHospital.latitude,
    longitude: defaultHospital.longitude,
  });

  const [caseType, setCaseType] = useState<EmergencyRequest['caseType']>('Trauma / Emergency');
  const [contactPerson, setContactPerson] = useState('Duty Medical Officer');
  const [contactPhone, setContactPhone] = useState('+91 98450 22110');
  const [requisitionRef, setRequisitionRef] = useState('');
  const [confirmNowAsHospital, setConfirmNowAsHospital] = useState(false);
  const [notes, setNotes] = useState('');
  const [requiredInHours, setRequiredInHours] = useState(4);

  // Optional confidential supporting document buffered to attach upon creation
  const [docCategory, setDocCategory] = useState<RequestDocCategory>('requisition_slip');
  const [pendingDocFile, setPendingDocFile] = useState<{
    originalName: string;
    mimeType: string;
    base64Data: string;
  } | null>(null);
  const [attachSampleSlip, setAttachSampleSlip] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (displayName && !requesterName) setRequesterName(displayName);
    setRequesterRelation(userRole === 'HOSPITAL' ? 'Hospital Coordinator' : 'Family Member');

    fetchApprovedHospitalsApi(sessionToken)
      .then((list) => {
        setApprovedHospitals(list);
        if (list.length > 0 && selectedHospitalKey === 'org-seed-victoria-hosp') {
          const matched = list.find((h) => h.id === 'org-seed-victoria-hosp') || list[0];
          if (matched) {
            setSelectedHospitalKey(`org:${matched.id}`);
            setHospitalLocation((prev) => ({
              ...prev,
              state: matched.state,
              district: matched.district || prev.district,
              city: matched.city,
              locality: matched.area || prev.locality,
              pinCode: matched.pinCode,
            }));
            setContactPhone((prevPhone) => matched.officialPhone || prevPhone);
          }
        }
      })
      .catch(() => setApprovedHospitals([]));

    if (sessionToken && userRole === 'HOSPITAL') {
      fetchHospitalDashboardApi(sessionToken)
        .then((ws) => {
          setMyApprovedHospitals(
            ws.hospital && ws.hospital.status === 'Approved' ? [ws.hospital] : []
          );
        })
        .catch(() => setMyApprovedHospitals([]));
    } else {
      setMyApprovedHospitals([]);
    }
  }, [isOpen, sessionToken, userRole, displayName]);

  const expectedExpiryIso = useMemo(
    () => new Date(Date.now() + requiredInHours * 60 * 60 * 1000).toISOString(),
    [requiredInHours]
  );

  if (!isOpen) return null;

  const isCustomHospital = selectedHospitalKey === 'custom';
  const selectedApprovedOrg = selectedHospitalKey.startsWith('org:')
    ? approvedHospitals.find((h) => `org:${h.id}` === selectedHospitalKey) || null
    : null;
  const selectedPresetHospital = selectedHospitalKey.startsWith('preset:')
    ? INDIAN_HOSPITALS.find((h) => `preset:${h.id}` === selectedHospitalKey) || null
    : null;

  const canConfirmDirectlyAsHospital =
    userRole === 'HOSPITAL' &&
    Boolean(selectedApprovedOrg && myApprovedHospitals.some((m) => m.id === selectedApprovedOrg.id));

  const handleHospitalSelect = (key: string) => {
    setSelectedHospitalKey(key);
    setConfirmNowAsHospital(false);
    if (key.startsWith('org:')) {
      const h = approvedHospitals.find((item) => `org:${item.id}` === key);
      if (h) {
        const geoFallback =
          INDIAN_HOSPITALS.find((ih) => ih.city.toLowerCase() === h.city.toLowerCase()) ||
          defaultHospital;
        setHospitalLocation({
          country: 'India',
          state: h.state,
          district: h.district || geoFallback.district,
          city: h.city,
          locality: h.area || geoFallback.area,
          pinCode: h.pinCode,
          latitude: geoFallback.latitude,
          longitude: geoFallback.longitude,
        });
        setContactPhone(h.officialPhone);
      }
      return;
    }
    if (key.startsWith('preset:')) {
      const found = INDIAN_HOSPITALS.find((h) => `preset:${h.id}` === key);
      if (found) {
        setHospitalLocation({
          country: 'India',
          state: found.state,
          district: found.district,
          city: found.city,
          locality: found.area,
          pinCode: found.pinCode,
          latitude: found.latitude,
          longitude: found.longitude,
        });
        setContactPhone(found.phone);
      }
    }
  };

  const resolvedHospitalName = isCustomHospital
    ? customHospitalName.trim()
    : selectedApprovedOrg?.officialName || selectedPresetHospital?.name || defaultHospital.name;

  const phoneCheck = validatePhoneForCountry(contactPhone, hospitalLocation.country || 'India');
  const isIndia = (hospitalLocation.country || 'India').trim().toLowerCase() === 'india';
  const pinCheck = isIndia
    ? validateIndianPinCode(hospitalLocation.pinCode)
    : { valid: hospitalLocation.pinCode.trim().length >= 3 };

  const submitForm = async (saveAsDraft: boolean) => {
    setFormError(null);

    if (!sessionToken) {
      setFormError('Please sign in to submit an authenticated blood request.');
      return;
    }
    if (!patientName.trim()) {
      setFormError('Enter a patient case alias or ward/IPD reference (do not share full private identity).');
      return;
    }
    if (!resolvedHospitalName) {
      setFormError('Specify the admitting hospital or healthcare institution.');
      return;
    }
    if (!hospitalLocation.state || !hospitalLocation.city || !pinCheck.valid) {
      setFormError('Complete Indian hospital location (State, District, City, and 6-digit PIN Code).');
      return;
    }
    if (!phoneCheck.valid) {
      setFormError(phoneCheck.error || 'Enter a valid +91 hospital contact phone number.');
      return;
    }

    setSubmitting(true);
    try {
      const requiredByDate = new Date(Date.now() + requiredInHours * 60 * 60 * 1000).toISOString();
      const hospitalAddress =
        selectedApprovedOrg?.registeredAddress ||
        selectedPresetHospital?.address ||
        `${hospitalLocation.locality ? `${hospitalLocation.locality}, ` : ''}${hospitalLocation.city}, ${hospitalLocation.state} ${hospitalLocation.pinCode}`;

      const result = await createAuthenticatedRequestApi(sessionToken, {
        patientName: patientName.trim(),
        requesterName: requesterName.trim() || displayName || 'Requester',
        requesterRelation,
        department: department.trim() || 'Emergency / Ward',
        bloodTypeNeeded,
        componentNeeded,
        unitsNeeded: Number(unitsNeeded),
        hospitalOrgId: selectedApprovedOrg?.id,
        hospitalName: resolvedHospitalName,
        hospitalAddress,
        hospitalContact: contactPhone.trim(),
        country: hospitalLocation.country || 'India',
        state: hospitalLocation.state,
        district: hospitalLocation.district,
        city: hospitalLocation.city,
        area: hospitalLocation.locality,
        pinCode: hospitalLocation.pinCode,
        latitude: hospitalLocation.latitude ?? defaultHospital.latitude,
        longitude: hospitalLocation.longitude ?? defaultHospital.longitude,
        urgency,
        caseType,
        contactPerson: contactPerson.trim() || 'Duty Medical Officer',
        contactPhone: contactPhone.trim(),
        requisitionRef: requisitionRef.trim() || undefined,
        notes: notes.trim(),
        requiredBy: requiredByDate,
        saveAsDraft,
        confirmInstitutionally: canConfirmDirectlyAsHospital && confirmNowAsHospital && !saveAsDraft,
        dataSource: dataMode,
      });

      let latestRequest = result.request;

      if (pendingDocFile) {
        const docRes = await uploadRequestDocApi(sessionToken, latestRequest.id, {
          category: docCategory,
          originalName: pendingDocFile.originalName,
          mimeType: pendingDocFile.mimeType,
          base64Data: pendingDocFile.base64Data,
        });
        latestRequest = docRes.request;
      } else if (attachSampleSlip) {
        const docRes = await uploadRequestDocApi(sessionToken, latestRequest.id, {
          category: docCategory,
          isSamplePrototypeDoc: true,
        });
        latestRequest = docRes.request;
      }

      upsertRequest(latestRequest);
      await refreshRequests();
      if (onSuccess) onSuccess(latestRequest);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit blood request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-red-600 text-white">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-red-700 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold">Structured Blood Request Submission</h3>
              <p className="text-xs text-red-100">
                Authenticity verification &amp; privacy-preserving hospital dispatch · IST
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-red-100 hover:text-white hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitForm(false);
          }}
          className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto"
        >
          {formError && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 font-medium">
              {formError}
            </div>
          )}

          {/* Patient Privacy Banner */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>
              <strong>Patient Privacy Safeguard:</strong> Enter an anonymized ward/case alias (e.g.,{' '}
              <span className="font-mono">Trauma Case #B-402</span>). Full patient medical history is never required or exposed to donors.
            </span>
          </div>

          {/* Patient Case Alias & Blood Group */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8">
              <label className="block font-bold text-slate-700 mb-1">Patient Case Alias / Ward ID *</label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="e.g., ICU Case #BLR-890"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block font-bold text-slate-700 mb-1">Blood Group Needed *</label>
              <select
                value={bloodTypeNeeded}
                onChange={(e) => setBloodTypeNeeded(e.target.value as BloodType)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono font-bold text-xs focus:ring-2 focus:ring-red-500 focus:bg-white"
              >
                <option value="O-">O- (Universal Red Cells)</option>
                <option value="O+">O+</option>
                <option value="A-">A-</option>
                <option value="A+">A+</option>
                <option value="B-">B-</option>
                <option value="B+">B+</option>
                <option value="AB-">AB-</option>
                <option value="AB+">AB+</option>
              </select>
            </div>
          </div>

          {/* Requester Details & Authorization */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Requesting Person Name</label>
              <input
                type="text"
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Relationship / Authorization</label>
              <select
                value={requesterRelation}
                onChange={(e) =>
                  setRequesterRelation(e.target.value as NonNullable<EmergencyRequest['requesterRelation']>)
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs"
              >
                <option value="Patient">Patient</option>
                <option value="Family Member">Family Member / Caregiver</option>
                <option value="Hospital Coordinator">Hospital Coordinator</option>
                <option value="Doctor">Treating Physician</option>
                <option value="Authorized Representative">Authorized Representative</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Authorized Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Trauma / Surgery / ICU"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs"
              />
            </div>
          </div>

          {/* Component Needed */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Component Required *</label>
            <select
              value={componentNeeded}
              onChange={(e) => setComponentNeeded(e.target.value as BloodComponent)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-semibold text-xs"
            >
              <option value="Whole Blood">Whole Blood</option>
              <option value="Platelets (Fresh Donor)">Platelets (Fresh Single-Donor Apheresis)</option>
              <option value="Red Blood Cells (PRBC)">Red Blood Cells (PRBC)</option>
              <option value="Fresh Frozen Plasma">Fresh Frozen Plasma (FFP)</option>
            </select>
          </div>

          {/* Units & Urgency */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Units (Bags/Pints) Needed</label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((u) => (
                  <button
                    type="button"
                    key={u}
                    onClick={() => setUnitsNeeded(u)}
                    className={`flex-1 py-1.5 rounded-lg font-mono font-bold text-xs transition-colors cursor-pointer ${
                      unitsNeeded === u
                        ? 'bg-red-600 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Urgency Priority Level</label>
              <div className="flex items-center gap-1.5">
                {(['Critical', 'Urgent', 'Standard'] as UrgencyLevel[]).map((lvl) => (
                  <button
                    type="button"
                    key={lvl}
                    onClick={() => {
                      setUrgency(lvl);
                      if (lvl === 'Critical') setRequiredInHours(4);
                      else if (lvl === 'Urgent') setRequiredInHours(12);
                      else setRequiredInHours(24);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      urgency === lvl
                        ? lvl === 'Critical'
                          ? 'bg-red-600 text-white'
                          : lvl === 'Urgent'
                          ? 'bg-amber-600 text-white'
                          : 'bg-blue-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-500">
                <Clock className="w-3 h-3 text-red-500" />
                <span>Required By: {formatDateTimeIST(expectedExpiryIso)}</span>
              </div>
            </div>
          </div>

          {/* Hospital & Clinical Department */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Hospital or Licensed Blood Bank *
              </label>
              <select
                value={selectedHospitalKey}
                onChange={(e) => handleHospitalSelect(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs"
              >
                {approvedHospitals.length > 0 && (
                  <optgroup label="Verified Institutional Hospitals & Blood Banks">
                    {approvedHospitals.map((h) => (
                      <option key={h.id} value={`org:${h.id}`}>
                        ✓ {h.officialName} ({h.city})
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Other Known Medical Centers (Requires Review)">
                  {INDIAN_HOSPITALS.map((h) => (
                    <option key={h.id} value={`preset:${h.id}`}>
                      {h.name} ({h.city})
                    </option>
                  ))}
                </optgroup>
                <option value="custom">Other Indian Hospital (Enter manually)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Clinical Case Type</label>
              <select
                value={caseType}
                onChange={(e) => setCaseType(e.target.value as EmergencyRequest['caseType'])}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs"
              >
                <option value="Trauma / Emergency">Trauma / Emergency Accident</option>
                <option value="Surgical Case">Emergency Surgery</option>
                <option value="Maternal / Delivery">Maternal Hemorrhage / Delivery</option>
                <option value="ICU Critical">ICU Critical Patient</option>
                <option value="Hematology / Oncology">Hematology / Cancer Patient</option>
                <option value="Pediatric Care">Pediatric Emergency</option>
              </select>
            </div>
          </div>

          {isCustomHospital && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Hospital Full Name *</label>
              <input
                type="text"
                required
                value={customHospitalName}
                onChange={(e) => setCustomHospitalName(e.target.value)}
                placeholder="e.g., Manipal Hospital Whitefield"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs"
              />
            </div>
          )}

          {/* Location Selector for Hospital */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
            <div className="font-bold text-slate-800">Hospital Geographic Details (India Hierarchy)</div>
            <LocationSelector
              idPrefix="req-hosp"
              value={hospitalLocation}
              onChange={setHospitalLocation}
              showCountry={false}
              compact
            />
          </div>

          {/* Physician / Coordinator Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Authorized Hospital Contact *</label>
              <input
                type="text"
                required
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Duty Medical Officer / Blood Bank Desk"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Hospital Phone (+91) *</label>
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98450 22110"
                className={`w-full px-3 py-2 bg-slate-50 border rounded-lg text-slate-900 font-mono text-xs ${
                  contactPhone && !phoneCheck.valid ? 'border-red-300' : 'border-slate-200'
                }`}
              />
              {contactPhone && !phoneCheck.valid && (
                <span className="text-[10px] text-red-600 block mt-0.5">{phoneCheck.error}</span>
              )}
            </div>
          </div>

          {/* Supporting Document & Verification Process Info (Zero self-verify bypass) */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-slate-900">
                    Authenticity Verification &amp; Supporting Documentation
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Selecting a hospital never auto-approves requests. Donor alerts remain locked until the hospital blood bank or a verification reviewer confirms authenticity.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Hospital Requisition Reference (Optional)
                </label>
                <input
                  type="text"
                  value={requisitionRef}
                  onChange={(e) => setRequisitionRef(e.target.value)}
                  placeholder="e.g., VIC-BB-2026-441"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supporting Document Category
                </label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as RequestDocCategory)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                >
                  <option value="requisition_slip">Hospital Blood Requisition Slip</option>
                  <option value="hospital_letter">Ward / Admission Letter</option>
                  <option value="doctor_prescription">Treating Physician Blood Order</option>
                  <option value="identity_auth">Requester Authorization</option>
                  <option value="other">Other Supporting Document</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg font-semibold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{pendingDocFile ? pendingDocFile.originalName : 'Attach PDF / Image (<=5MB)'}</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 5 * 1024 * 1024) {
                        setFormError('Supporting document must be 5 MB or smaller.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        setPendingDocFile({
                          originalName: f.name,
                          mimeType: f.type || 'application/pdf',
                          base64Data: String(reader.result || ''),
                        });
                        setAttachSampleSlip(false);
                      };
                      reader.readAsDataURL(f);
                      e.target.value = '';
                    }}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setAttachSampleSlip((v) => !v);
                    setPendingDocFile(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                    attachSampleSlip
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>{attachSampleSlip ? 'Sample Requisition Attached ✓' : 'Attach Sample Slip'}</span>
                </button>
              </div>

              {(pendingDocFile || attachSampleSlip) && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingDocFile(null);
                    setAttachSampleSlip(false);
                  }}
                  className="text-[11px] font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  Clear attachment
                </button>
              )}
            </div>

            {canConfirmDirectlyAsHospital && (
              <label className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmNowAsHospital}
                  onChange={(e) => setConfirmNowAsHospital(e.target.checked)}
                  className="mt-0.5 accent-emerald-600"
                />
                <span className="text-emerald-950 text-[11px]">
                  <strong className="inline-flex items-center gap-1">
                    <Building2 className="w-3 h-3" /> Confirm Institutionally as Authorized Rep of{' '}
                    {selectedApprovedOrg?.officialName}:
                  </strong>{' '}
                  Verifies authenticity immediately through your approved institutional account.
                </span>
              </label>
            )}
          </div>

          {/* Clinical Instructions / Notes */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Coordination Instructions</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Coordinate at Ground Floor Blood Bank Desk. Carry Government ID."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 text-xs"
            />
          </div>

          {/* Footer Submit Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 text-slate-600 font-semibold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || !patientName.trim()}
              onClick={() => submitForm(true)}
              className="px-4 py-2 border border-slate-300 text-slate-800 font-semibold rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Save as Draft
            </button>
            <button
              type="submit"
              disabled={submitting || !patientName.trim()}
              className="px-5 py-2 bg-red-600 hover:bg-red-700 active:bg-red-800 disabled:bg-slate-300 text-white font-bold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Submitting...'
                  : canConfirmDirectlyAsHospital && confirmNowAsHospital
                  ? 'Publish Confirmed Hospital Request'
                  : 'Submit for Authenticity Verification'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
