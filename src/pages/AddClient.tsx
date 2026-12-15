import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import AppleInput from '../components/AppleInput';
import { EditorLayout, EditorPage } from '../components/ui/editor/Editor';
import EditorSection from '../components/ui/editor/EditorSection';
import { clientsApi, referralsApi } from '../services/api';
import { Client, Referral } from '../types';
import ClientReferralFields from '../components/ClientReferralFields';
import SearchableCountryNameSelector from '../components/SearchableCountryNameSelector';
import SearchableLanguageSelector from '../components/SearchableLanguageSelector';
import { useAuth } from '../context/AuthContext';
import { clientWorkflowStatusLabels, clientWorkflowStatusSelectOptions, normalizeClientWorkflowStatus } from '../config/clientWorkflowStatus';
import { detectPhoneLocaleAutofill } from '../utils/countries';

const cropImageToProfileSquare = (file: File, size = 200): Promise<File> => {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Image editor is not available in this browser.');

        const sourceSize = Math.min(image.naturalWidth, image.naturalHeight);
        const sourceX = (image.naturalWidth - sourceSize) / 2;
        const sourceY = (image.naturalHeight - sourceSize) / 2;
        context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, size, size);

        canvas.toBlob((blob) => {
          URL.revokeObjectURL(objectUrl);
          if (!blob) {
            reject(new Error('Could not prepare profile picture.'));
            return;
          }
          const baseName = file.name.replace(/\.[^/.]+$/, '').trim() || 'profile-picture';
          resolve(new File([blob], `${baseName}-profile.jpg`, { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.9);
      } catch (cropError) {
        URL.revokeObjectURL(objectUrl);
        reject(cropError);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read this image file.'));
    };

    image.src = objectUrl;
  });
};

const AddClient: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [formData, setFormData] = useState<Partial<Client>>({
    workflowStatus: normalizeClientWorkflowStatus(new URLSearchParams(location.search).get('workflowStatus')) as Partial<Client>['workflowStatus'],
    country: 'CZ',
    language: 'EN'
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(null);
  const [profilePicturePreviewUrl, setProfilePicturePreviewUrl] = useState<string | null>(null);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const lastAutoDetectedCountry = useRef<string | null>(null);

  useEffect(() => {
    referralsApi.getAll().then((response) => setReferrals(response.data || [])).catch(() => setReferrals([]));
  }, []);

  const handlePhoneChange = (value: string) => {
    const autofill = detectPhoneLocaleAutofill(value);
    if (autofill && autofill.countryCode !== lastAutoDetectedCountry.current) {
      lastAutoDetectedCountry.current = autofill.countryCode;
      setFormData((current) => ({ ...current, phone: value, country: autofill.countryCode, language: autofill.language }));
      return;
    }
    setFormData((current) => ({ ...current, phone: value }));
  };

  useEffect(() => {
    return () => {
      if (profilePicturePreviewUrl) URL.revokeObjectURL(profilePicturePreviewUrl);
    };
  }, [profilePicturePreviewUrl]);

  // Fetch next display ID on mount
  useEffect(() => {
    let active = true;
    const fetchNextDisplayId = async () => {
      try {
        const response = await clientsApi.getNextDisplayId();
        if (active && response.data) {
          const nextId = Number(response.data);
          setFormData(prev => ({
            ...prev,
            display_id: nextId
          }));
        }
      } catch (err) {
        console.error('Error fetching next display ID:', err);
        if (active) {
          setFormData(prev => ({
            ...prev,
            display_id: 1001
          }));
        }
      }
    };

    fetchNextDisplayId();
    return () => { active = false; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleSave();
  };

  const handleSave = async () => {
    if (!formData.firstName || !formData.lastName || !formData.phone) {
      setError('First name, last name, and phone are required');
      return;
    }
    const selectedReferral = referrals.find((item) => item._id === (typeof formData.referralId === 'object' ? formData.referralId?._id : formData.referralId));
    if (String(selectedReferral?.name || '').toLowerCase() === 'friend') {
      if (!formData.referralPersonType) {
        setError('Choose whether the friend is an existing client or someone else.');
        return;
      }
      if (formData.referralPersonType === 'existing_client' && !formData.referralClientId) {
        setError('Search for and select the existing client who made the referral.');
        return;
      }
      if (formData.referralPersonType === 'someone_else' && (formData.referralPersonName || '').trim().length < 2) {
        setError('Enter at least 2 characters for the referring person’s name.');
        return;
      }
    }

    setSaving(true);
    setError('');

    try {
      const dataToSave = {
        ...formData,
        signupDate: formData.signupDate || new Date()
      };

      console.log('Saving client with data:', dataToSave);
      const response = await clientsApi.create(dataToSave as Omit<Client, '_id'>);
      console.log('Client created successfully:', response);
      const createdClient = response.data as Client;
      const createdClientId = createdClient._id;

      if (profilePictureFile && createdClientId) {
        await clientsApi.uploadProfilePicture(createdClientId, profilePictureFile);
      }

      // Navigate based on user role
      const rolePrefix = user?.role === 'admin' ? '/admin' :
                        user?.role === 'medical_advisor' ? '/medical' :
                        user?.role === 'provider' ? '/provider' :
                        user?.role === 'facilitator' ? '/facilitator' : '';
      navigate(`${rolePrefix}/clients`);
    } catch (err: any) {
      console.error('Error saving client:', err);
      const errorMessage = err.response?.data?.message || err.message || 'Failed to create client';
      setError(Array.isArray(errorMessage) ? errorMessage.join(', ') : errorMessage);
      setSaving(false);
    }
  };

  const handleProfilePictureSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }

    try {
      const croppedFile = await cropImageToProfileSquare(file, 200);
      if (profilePicturePreviewUrl) URL.revokeObjectURL(profilePicturePreviewUrl);
      setProfilePictureFile(croppedFile);
      setProfilePicturePreviewUrl(URL.createObjectURL(croppedFile));
      setError('');
    } catch (cropError: any) {
      console.error('Error preparing profile picture:', cropError);
      setError(cropError?.message || 'Could not prepare profile picture.');
    }
  };

  const duplicateEmail = /email.*already (registered|exists)|duplicate email/i.test(error);
  const duplicateId = /display id.*already exists/i.test(error);
  const clientForm = useRef<HTMLFormElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!error) return;
    const field = clientForm.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
    if (field) {
      field.focus({ preventScroll: true });
      field.scrollIntoView?.({ block: 'center' });
    } else problem.current?.focus();
  }, [error]);

  const handleCancel = () => {
    // Navigate based on user role
    const rolePrefix = user?.role === 'admin' ? '/admin' :
                      user?.role === 'medical_advisor' ? '/medical' :
                      user?.role === 'provider' ? '/provider' :
                      user?.role === 'facilitator' ? '/facilitator' : '';
    navigate(`${rolePrefix}/clients`);
  };

  const workflowStatus = normalizeClientWorkflowStatus(formData.workflowStatus);
  const fullName = [formData.firstName, formData.lastName].filter(Boolean).join(' ');
  const summary = (
    <dl>
      <div><dt>Client ID</dt><dd>{formData.display_id || 'Auto-generated'}</dd></div>
      <div><dt>Name</dt><dd>{fullName || 'Not entered'}</dd></div>
      <div><dt>Country</dt><dd>{formData.country || 'Not set'}</dd></div>
      <div><dt>Status</dt><dd>{clientWorkflowStatusLabels[workflowStatus] || workflowStatus}</dd></div>
    </dl>
  );

  return (
    <EditorPage title="Add New Client" busy={saving} onCancel={handleCancel}>
      <form ref={clientForm} className="booking-editor-form" onSubmit={handleSubmit} noValidate>
        <EditorLayout
          summaryLabel="Client summary"
          summary={summary}
          compactLabel="New client"
          compactValue={fullName || 'Not named yet'}
          submitLabel={saving ? 'Saving...' : 'Save Client'}
          disabled={saving}
        >
          {error && !duplicateEmail && !duplicateId && (
            <div ref={problem} tabIndex={-1} role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <EditorSection number={1} title="Identity">
            <div className="flex flex-col items-center justify-center gap-3 rounded-apple border border-apple-gray-200 bg-apple-gray-50 p-5">
              <div className="relative h-[160px] w-[160px] overflow-hidden rounded-full border border-apple-gray-200 bg-white shadow-sm sm:h-[200px] sm:w-[200px]">
                {profilePicturePreviewUrl ? (
                  <img src={profilePicturePreviewUrl} alt="Client profile preview" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-sm font-medium text-apple-gray-400">Profile</div>
                )}
                <label className="absolute inset-x-0 bottom-0 flex cursor-pointer items-center justify-center bg-black/55 px-3 py-3 text-sm font-medium transition hover:bg-black/70" style={{ color: '#fff' }}>
                  Upload Photo
                  <input type="file" accept="image/*" onChange={handleProfilePictureSelect} className="hidden" disabled={saving} />
                </label>
              </div>
              <p className="text-center text-xs text-apple-gray-500">Images are center-cropped to a 200 x 200 profile picture after save.</p>
            </div>

            <AppleInput
              label="Client ID"
              error={duplicateId ? error : undefined}
              value={formData.display_id?.toString() || ''}
              onChange={(value) => { if (duplicateId) setError(''); setFormData({ ...formData, display_id: value ? parseInt(value) : undefined }); }}
              placeholder="Auto-generated"
              type="number"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <AppleInput
                label="First Name"
                value={formData.firstName || ''}
                onChange={(value) => setFormData({ ...formData, firstName: value })}
                placeholder="Enter first name"
                required
              />
              <AppleInput
                label="Last Name"
                value={formData.lastName || ''}
                onChange={(value) => setFormData({ ...formData, lastName: value })}
                placeholder="Enter last name"
                required
              />
            </div>

            <div>
              <SearchableCountryNameSelector
                label="Country"
                value={formData.country}
                onChange={(countryCode) => setFormData((current) => ({ ...current, country: countryCode }))}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-apple-gray-700 mb-1">Gender</label>
              <select
                className="w-full px-3 py-2 border border-apple-gray-200 rounded-apple focus:outline-none focus:ring-2 focus:ring-apple-blue/20 bg-white text-sm"
                value={formData.gender || ''}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value as Client['gender'] })}
              >
                <option value="">Select gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
                <option value="prefer-not-to-say">Prefer not to say</option>
              </select>
            </div>
          </EditorSection>

          <EditorSection number={2} title="Contact">
            <AppleInput
              label="Email"
              error={duplicateEmail ? error : undefined}
              value={formData.email || ''}
              onChange={(value) => { if (duplicateEmail) setError(''); setFormData({ ...formData, email: value }); }}
              placeholder="Enter email address"
              type="email"
            />

            <div className="rounded-apple border border-apple-gray-200 bg-apple-gray-50 px-3 py-2 text-sm text-apple-gray-600">
              A secure client portal PIN is generated automatically after save and can be resent from the client profile.
            </div>

            <div>
              <AppleInput
                label="Phone"
                value={formData.phone || ''}
                onChange={handlePhoneChange}
                placeholder="Enter full number with country code"
                required
                hint="Country and language auto-fill from the number's country code (e.g. +48 for Poland) and can still be edited manually."
              />
            </div>

            <AppleInput
              label="Address"
              value={formData.address || ''}
              onChange={(value) => setFormData({ ...formData, address: value })}
              placeholder="Enter address"
            />
          </EditorSection>

          <EditorSection number={3} title="Language & referral">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <SearchableLanguageSelector
                  label="Preferred Language"
                  value={formData.language || 'EN'}
                  onChange={(languageCode) => setFormData((current) => ({ ...current, language: languageCode }))}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-apple-gray-700 mb-1">Workflow Status</label>
                <select
                  className="w-full px-3 py-2 border border-apple-gray-200 rounded-apple focus:outline-none focus:ring-2 focus:ring-apple-blue/20 bg-white text-sm"
                  value={workflowStatus}
                  onChange={(e) => setFormData({ ...formData, workflowStatus: e.target.value as any })}
                >
                  {clientWorkflowStatusSelectOptions.map((status) => (
                    <option key={status} value={status}>
                      {clientWorkflowStatusLabels[status] || status}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-apple-gray-700 mb-1">Signup Date</label>
                <input
                  type="date"
                  className="w-full px-3 py-2 border border-apple-gray-200 rounded-apple focus:outline-none focus:ring-2 focus:ring-apple-blue/20 bg-white text-sm"
                  value={typeof formData.signupDate === 'string' ? formData.signupDate : formData.signupDate?.toISOString().split('T')[0] || ''}
                  onChange={(e) => setFormData({ ...formData, signupDate: e.target.value } as Partial<Client>)}
                />
              </div>
            </div>

            <ClientReferralFields value={formData} referrals={referrals} onChange={(patch) => setFormData((current) => ({ ...current, ...patch }))} />
          </EditorSection>
        </EditorLayout>
      </form>
    </EditorPage>
  );
};

export default AddClient;
