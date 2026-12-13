// Generated from the API-owned shared contract. Do not edit this snapshot.
// Canonical compatibility contracts shared by API and admin. Wire DTOs are separately generated in OpenAPI.
import type { ClientWorkflowStatus } from './workflow-status';
import type { BookingType, EventType, EventTypeConfig } from './event-types';

export type { EventTypeConfig };

export interface Retreat {
  creationRequestId?: string;
  createDefaultCeremonies?: boolean;
  ceremonyDays?: number[];
  ceremonyDefaultDates?: string[];
  ceremonyInitializationState?: 'pending' | 'complete';
  ceremonyInitializationWarning?: string;
  _id?: string;
  name: string;
  code?: string;
  retreatCode?: string;
  location_town?: string;
  locationTown?: string;
  location: string;
  startDate?: Date | string;
  startTime?: string;
  endDate?: Date | string;
  endTime?: string;
  capacity?: number;
  ceremonyCount?: number;
  currentOccupancy?: number;
  description?: string;
  houseId?: string | House;
  helpers?: string;
  retreatStaff?: RetreatStaffAssignment[];
  status?: 'active' | 'completed' | 'cancelled' | 'upcoming';
  type?: EventType;
  capabilities?: EventTypeConfig;
  backgroundColor?: string; // Added for custom background color
  textColor?: string;
  heroImageS3Key?: string;
  heroImageFileName?: string;
  heroImageMimeType?: string;
  heroImageSource?: 'retreat' | 'house';
  disabled?: boolean;
  showOnSite?: boolean;
  websitePricing?: Record<string, any>;
  websiteContent?: Record<string, any>;
  referralCommissionPercentage?: number | null;
  createdAt?: string;
  updatedAt?: string;
  // Legacy format support
  dates?: {
    startDate?: string;
    endDate?: string;
    startTime?: string;
    endTime?: string;
  };
}

export interface RetreatStaffAssignment {
  _id?: string;
  contactId?: string | ContactBookEntry;
  role?: 'helper' | 'cook' | 'second_helper' | string;
  name?: string;
  phone?: string;
  email?: string;
  startDate?: Date | string;
  startTime?: string;
  endDate?: Date | string;
  endTime?: string;
  plannedSalary?: number;
  salaryCurrency?: 'USD' | 'EUR' | 'CZK' | 'PLN' | 'GBP' | string;
  notes?: string;
}

export interface House {
  _id?: string;
  name?: string;
  address?: string;
  generalTown?: string;
  general_town?: string;
  googleMapLink?: string;
  google_map_link?: string;
  onlineProfileLink?: string;
  capacity?: number;
  numberOfRooms?: number;
  numberOfBathrooms?: number;
  bedrooms?: number | Array<{ _id?: string; name: string; floor?: string; beds?: number; bedCount?: number; bathroomName?: string; notes?: string; active?: boolean; hasBathroom?: boolean; allowsSharing?: boolean }>;
  allowsRoomSharing?: boolean;
  amenities?: string[];
  description?: string;
  status?: 'available' | 'occupied' | 'maintenance';
  pricePerNight?: number;
  allInclusive?: boolean;
  payingForElectricity?: boolean;
  bookingSource?: 'Airbnb' | 'Owner';
  heroImageS3Key?: string;
  heroImageFileName?: string;
  heroImageMimeType?: string;
  createdAt?: string;
  updatedAt?: string;
  // Legacy format support
  city?: string;
  guestCapacity?: number;
}

export interface BoosterOffer {
  _id?: string;
  retreatId: string | Retreat;
  ceremonyId: string | Ceremony;
  ceremonyNumber: number;
  arrivalAt: string;
  departureAt: string;
  capacity: number;
  price?: number;
  currency: 'CZK' | 'EUR' | 'PLN' | 'USD' | 'GBP';
  publicNotes?: string;
  published: boolean;
  reserved?: number;
  remaining?: number;
}

export interface ContactBookEntry {
  _id?: string;
  name: string;
  role: string;
  organization?: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  location?: string;
  languages?: string[];
  tags?: string[];
  notes?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReferralRateTier {
  minPrice: number;
  ratePercent: number;
}

export interface ReferralRateRule {
  effectiveFrom: string;
  effectiveTo?: string | null;
  tiers: ReferralRateTier[];
  notes?: string;
}

export interface ReferralCommissionPackage {
  key: string; name: string; effectiveFrom: string; effectiveTo?: string;
  bookingCurrency: string; kind: 'percentage' | 'fixed'; ratePercent?: number;
  tiers?: ReferralRateTier[]; amount?: number; currency?: string;
  rates?: { effectiveFrom: string; ratePercent?: number }[];
}

export interface ReferralNotificationSettings {
  assignmentNotificationsEnabled: boolean;
  invoiceSentNotificationsEnabled: boolean;
  invoicePaidNotificationsEnabled: boolean;
  bookingIssuedNotificationsEnabled: boolean;
  retreatCompletedNotificationsEnabled: boolean;
}

export interface Referral {
  payoutCurrency?: string;
  commissionMode?: 'dated_percentage' | null;
  assignmentNotificationsEnabled?: boolean;
  assignmentNotificationLanguage?: string;
  invoiceSentNotificationsEnabled?: boolean;
  invoicePaidNotificationsEnabled?: boolean;
  bookingIssuedNotificationsEnabled?: boolean;
  retreatCompletedNotificationsEnabled?: boolean;

  influenceCommissionPercentage?: number | null;
  allowRepeatBookingCredit?: boolean;

  _id?: string;
  name: string;
  referralCode?: string;
  defaultCommissionPercentage?: number;
  rateSchedule?: ReferralRateRule[];
  commissionPackages?: ReferralCommissionPackage[];
  email?: string;
  phone?: string;
  notes?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReferralPaymentReconciliation {
  expenseId: string; amount: number; currency: string; paidAt?: string;
  description?: string; receiptNumber?: string; provenance?: unknown;
  allocatedAmount?: number; unallocatedAmount?: number; allocation: string;
}

export interface ReferralReportRow {
  paymentReconciliationRequired?: boolean;
  paymentReconciliation?: ReferralPaymentReconciliation[];
  usdEquivalent?: number; usdEquivalentKind?: 'estimate' | 'recorded' | 'equivalent'; usdEquivalentRateDate?: string; usdEquivalentSource?: string; usdEquivalentIssue?: string;
  payoutCurrency?: string; payoutAmount?: number; payoutEstimate?: boolean; payoutConversionIssue?: string; exchangeRate?: number; exchangeRateDate?: string; exchangeRateSource?: string;
  /** Canonical payment reference supplied by the referral report. */
  refereeId?: string;
  attributionType?: string;
  attributionEvidence?: string;

  signupDate?: string;
  source?: string;
  commissionKind?: 'percentage' | 'fixed';
  packageName?: string;
  commissionIssue?: string;
  bookingId: string;
  bookingNumber?: number;
  bookingStatus?: string;
  registrationDate?: string;
  firstPaymentDate?: string;
  clientId: string;
  clientDisplayId?: number;
  clientName: string;
  clientEmail?: string;
  clientPhone?: string;
  referralId: string;
  referralName: string;
  referralCode?: string;
  referredByType?: 'referral' | 'friend_client' | 'friend_name';
  referredByLabel?: string;
  referralPersonType?: 'existing_client' | 'someone_else';
  referralClientId?: string;
  referralPersonName?: string;
  commissionPercentage: number;
  retreatId: string;
  retreatName?: string;
  retreatCode?: string;
  retreatStartDate?: string;
  amountOwed: number;
  owedCurrency: string;
  bookingAmount: number;
  bookingCurrency: string;
  paid?: boolean;
  expenseId?: string;
  paidAt?: string;
  expenseDescription?: string;
  expenseReceiptNumber?: string;
}

export interface Client {
  _id?: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneCountryCode?: string;
  loginPin?: string;
  phone: string;
  address: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  dateOfBirth?: Date | string;
  emergencyContact?: string;
  emergencyContactPhone?: string;
  emergencyContactEmail?: string;
  emergencyContactRelationship?: string;
  medicalConditions?: string;
  dietaryRestrictions?: string;
  status?: 'active' | 'inactive' | 'suspended';
  workflowStatus?: ClientWorkflowStatus;
  blacklistReason?: string;
  blacklistDate?: Date | string;
  display_id?: number;
  // No hardcoded enum: the valid/active set is server-configured (see
  // LanguagesService) and can change without a contract/type update.
  language?: string;
  initialContactDate?: Date | string;
  conversionDate?: Date | string;
  firstContactDate?: Date | string;
  source?: string;
  referralId?: string | Referral | null;
  referralPersonType?: 'existing_client' | 'someone_else';
  referralClientId?: string | Client;
  referralPersonName?: string;
  referralCommissionPercentage?: number | null;
  referralAttributionType?: 'direct' | 'self_identified' | 'na';
  rejectionReason?: string;
  tags?: string[];
  notes?: string;
  preferredName?: string;
  occupation?: string;
  gender?: 'male' | 'female' | 'other' | 'prefer-not-to-say';
  height?: string;
  weight?: number;
  depositFormHash?: string;
  accessCode?: string;
  // Screening fields
  whySeekingIboga?: string;
  whatToChange?: string;
  previousPlantMedicines?: string;
  spiritualBackground?: string;
  childhood?: string;
  traumaHistory?: string;
  mentalHealthHistory?: string;
  depressionSince?: string;
  depressionDetails?: string;
  anxietySince?: string;
  anxietyDetails?: string;
  psychiatristCare?: boolean;
  psychiatristCareDetails?: string;
  addictionHistory?: string;
  heartConditions?: string;
  liverConditions?: string;
  asthmaConditions?: string;
  otherMedicalComplications?: string;
  bloodPressureIssues?: string;
  bloodPressureStatus?: 'higher' | 'normal' | 'lower' | string;
  bloodPressureValue?: string;
  seizureHistory?: string;
  psychoticEpisodes?: string;
  currentMedications?: string;
  recreationalDrugs?: string;
  nicotineHistory?: string;
  nicotineCurrent?: boolean;
  nicotineWantsToQuit?: boolean;
  nicotineSince?: string;
  nicotinePerDay?: string;
  nicotineNotes?: string;
  vitaminsSupplements?: string | {
    vitaminD?: boolean;
    vitaminB12?: boolean;
    vitaminC?: boolean;
    omega3?: boolean;
    magnesium?: boolean;
    zinc?: boolean;
    iron?: boolean;
    probiotics?: boolean;
    multivitamin?: boolean;
    kratom?: boolean;
    creatine?: boolean;
    creatineFrequency?: string;
    creatineGrams?: string;
    other?: boolean;
    details?: string;
    otherDetails?: string;
  };
  alcoholConsumption?: string;
  alcoholSober?: boolean;
  alcoholUse?: {
    wine?: { selected?: boolean; frequency?: string; amount?: string };
    beer?: { selected?: boolean; frequency?: string; amount?: string };
    whiskey?: { selected?: boolean; frequency?: string; amount?: string };
    vodka?: { selected?: boolean; frequency?: string; amount?: string };
  };
  suicidalThoughts?: string;
  hospitalizations?: string;
  allergies?: string;
  specialRequests?: string;
  weightRange?: string;
  pregnancyStatus?: string;
  screeningCompletedDate?: Date | string;
  screeningData?: Record<string, any>;
  preferredLanguage?: string;
  screeningCallAt?: Date | string | null;
  screeningCallTimeZone?: string | null;
  handwritingImageUrl?: string;
  profilePictureUrl?: string;
  profilePictureS3Key?: string;
  profilePictureFileUploadId?: string;
  followUpDate?: Date | string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  signupDate?: Date | string;
  createdAt?: string;
  updatedAt?: string;
  // Legacy support
  fname?: string;
  lname?: string;
}

export const REFERRAL_ATTRIBUTION_OPTIONS = [
  { value: 'direct', label: 'DIRECT' },
  { value: 'self_identified', label: 'Self-Identified' },
  { value: 'declined', label: 'Declined' },
  { value: 'unknown', label: 'Unknown' },
  { value: 'self', label: 'SELF' },
] as const;

export type ReferralAttributionValue = typeof REFERRAL_ATTRIBUTION_OPTIONS[number]['value'];

export interface RetreatClient {
  referralAttribution?: 'inherit' | 'self' | 'direct' | 'self_identified' | 'declined' | 'unknown' | 'influenced' | string;
  referralPartnerId?: string;
  referralEvidence?: string;
  referralVerifiedDate?: string | Date;
  referralPaymentNote?: string;
  firstPaymentDate?: string | Date;
  paidAt?: string | Date;
  referralAttributionHistory?: Array<{ at: string; actor: string; from: any; to: any; evidence: string }>;

  _id?: string;
  bookingNumber?: number;
  bookingHash?: string; // 20-character alphanumeric hash for linking payments
  retreatId: string;
  clientId: string;
  paymentRequestId?: string | PaymentRequest;
  bookingType?: BookingType; // Type of booking
  ceremonyId?: string | Ceremony;
  ceremonyNumber?: number;
  contractGateOverride?: boolean | null;
  registrationDate: Date | string;
  checkInDate: Date | string;
  checkOutDate: Date | string;
  totalAmount: number;
  totalAmountUsd?: number;
  currency?: 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP';
  amountPaid?: number;
  amountPaidUsd?: number;
  status?: 'pending' | 'conditional' | 'confirmed' | 'approved' | 'declined' | 'moved' | 'checked-in' | 'checked-out' | 'cancelled';
  cancellationReason?: string;
  cancellationDepositTreatment?: 'no_refund' | 'partial_refund' | 'full_refund' | 'credit_transfer';
  cancellationNotes?: string;
  cancelledAt?: string | Date;
  cancelledBy?: string;
  roomAssignment?: string;
  accommodationKey?: string;
  accommodationLabel?: string;
  roomType?: 'shared' | 'private' | 'private_ensuite' | 'unspecified';
  roomNumber?: string;
  sharedWithBookingIds?: string[];
  roomAdjustmentType?: 'none' | 'discount' | 'surcharge';
  roomAdjustmentAmount?: number;
  specialRequests?: string;
  notes?: string;
  bookingConfirmationHistory?: BookingConfirmationHistoryEntry[];
  arrivalLogistics?: BookingArrivalLogistics;
  departureLogistics?: BookingDepartureLogistics;
  createdAt?: string;
  updatedAt?: string;
}

export interface BookingArrivalLogistics {
  transportMethod?: 'car' | 'train' | 'airplane';
  needsPickup?: boolean;
  pickupTime?: string | Date;
  pickupLocation?: string;
  pickupDriver?: string;
  pickupCostAmount?: number;
  pickupCostCurrency?: 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP';
  clientPaysForPickup?: boolean;
  clientPickupPaymentAmount?: number;
  clientPickupPaymentCurrency?: 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP';
  notes?: string;
}

export interface BookingDepartureLogistics {
  dropOffWho?: string;
  dropOffTime?: string | Date;
  dropOffLocation?: string;
  notes?: string;
}

export interface BookingConfirmationHistoryEntry {
  _id?: string;
  iteration: number;
  action?: 'created' | 'updated' | 'sent';
  reason: string;
  language?: string;
  sentAt?: string;
  createdAt?: string;
  createdBy?: string;
  sentEmailId?: string;
  sentEmailDisplayId?: number;
  retreatId?: string;
  paymentRequestId?: string;
  snapshot?: {
    bookingNumber?: number;
    bookingStatus?: string;
    clientId?: string;
    clientDisplayId?: number;
    clientName?: string;
    clientEmail?: string;
    retreatId?: string;
    retreatName?: string;
    retreatCode?: string;
    retreatStartDate?: string;
    retreatEndDate?: string;
    retreatStartTime?: string;
    retreatEndTime?: string;
    paymentRequestId?: string;
    paymentRequestDisplayId?: number;
    totalAmount?: number;
    currency?: string;
    amountPaid?: number;
  };
}

export interface BookingActivityEvent {
  id: string;
  type: 'file_uploaded' | 'step' | 'email' | 'payment' | 'medical_decision' | 'packet' | 'status_change' | 'booking';
  title: string;
  description?: string;
  occurredAt: string;
  actor?: string;
  automatic: boolean;
  source: string;
  sourceId?: string;
  href?: string;
  metadata?: Record<string, any>;
}

export interface ClientMedical {
  _id?: string;
  clientId: string;
  retreatId: string;

  // Liver Panel
  liverPanelReceivedDate?: Date | string;
  liverPanelResults?: string;
  liverPanelFilePath?: string;
  liverPanelFileName?: string;
  liverPanelFileSize?: number;
  liverPanelS3Key?: string;
  liverPanelSentToAdvisorDate?: Date | string;
  liverPanelAdvisorNotes?: string;
  liverPanelStatus?: 'pending' | 'received' | 'reviewed' | 'approved' | 'rejected';

  // EKG
  ekgReceivedDate?: Date | string;
  ekgResults?: string;
  ekgFilePath?: string;
  ekgFileName?: string;
  ekgFileSize?: number;
  ekgS3Key?: string;
  ekgSentToAdvisorDate?: Date | string;
  ekgAdvisorNotes?: string;
  ekgStatus?: 'pending' | 'received' | 'reviewed' | 'approved' | 'rejected';

  // Questionnaire
  questionnaireReceivedDate?: Date | string;
  questionnaireStatus?: 'pending' | 'received' | 'reviewed' | 'approved' | 'rejected';
  questionnaireNotes?: string;

  // Medications Form
  medicationsFormReceivedDate?: Date | string;
  medicationsFormFilePath?: string;
  medicationsFormFileName?: string;
  medicationsFormStatus?: 'pending' | 'received' | 'reviewed' | 'approved' | 'rejected';
  medicationsFormNotes?: string;

  // Food Intake
  foodIntakeReceivedDate?: Date | string;
  foodIntakeFilePath?: string;
  foodIntakeFileName?: string;
  foodIntakeStatus?: 'pending' | 'received' | 'sent_to_cook';
  foodIntakeSentToCookDate?: Date | string;
  foodIntakeNotes?: string;

  // Medical Advisor
  medicalAdvisorName?: string;
  medicalAdvisorEmail?: string;
  finalMedicalClearance?: boolean;
  medicalClearanceDate?: Date | string;
  medicalClearanceNotes?: string;
  generalNotes?: string;

  createdAt?: string;
  updatedAt?: string;
}

export interface Requirement {
  _id?: string;
  name: string;
  description: string;
  weeksBeforeRetreat: number;
  gracePeriodWeeks?: number;
  category: 'questionnaire' | 'medical' | 'dietary' | 'document' | 'payment' | 'other';
  isActive?: boolean;
  requiresFile?: boolean;
  requiresAmount?: boolean;
  requiresApproval?: boolean;
  instructions?: string;
  priority?: 'low' | 'medium' | 'high' | 'critical';
  order?: number;
  dependsOn?: string[]; // Array of requirement IDs that must be completed first
  createdAt?: string;
  updatedAt?: string;
}

export interface ClientRequirement {
  _id?: string;
  clientId: string;
  retreatId: string;
  requirementId: string;
  status?: 'pending' | 'sent' | 'received' | 'reviewed' | 'approved' | 'rejected' | 'overdue' | 'waived';
  sentDate?: Date | string;
  dueDate?: Date | string;
  receivedDate?: Date | string;
  reviewedDate?: Date | string;
  approvedDate?: Date | string;

  // File information
  filePath?: string;
  fileName?: string;
  fileSize?: number;
  fileType?: string;

  // Payment/Amount information
  amount?: number;
  currency?: 'CZK' | 'EUR' | 'PLN' | 'GBP';
  paymentMethod?: string;

  // Approval information
  approvalStatus?: 'pending' | 'approved' | 'rejected' | 'needs_review';
  approvedBy?: string;
  rejectedBy?: string;
  rejectionReason?: string;

  // Links and external references
  linkUrl?: string;
  externalReference?: string;

  notes?: string;
  reviewerNotes?: string;
  clientNotes?: string;
  isOverdue?: boolean;
  daysPastDue?: number;

  // Medical specific fields
  medicalReviewed?: boolean;
  medicalApproved?: boolean;
  medicalNotes?: string;

  createdAt?: string;
  updatedAt?: string;

  // Populated fields
  requirement?: Requirement;
}

export interface Note {
  _id?: string;
  title: string;
  content: string;
  type: 'client' | 'retreat' | 'general';
  clientId?: string | Client;
  retreatId?: string | Retreat;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  tags?: string[];
  createdBy?: string;
  creator?: string;
  isArchived?: boolean;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Reminder {
  _id?: string;
  clientId: string;
  retreatId: string;
  requirementId?: string;
  title: string;
  description: string;
  dueDate: Date | string;
  status?: 'pending' | 'sent' | 'completed' | 'dismissed' | 'overdue';
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  actionType: 'ask_for_document' | 'review_document' | 'follow_up' | 'medical_clearance' | 'general' | 'payment';
  assignedTo?: string;
  completedDate?: Date | string;
  notes?: string;
  isRecurring?: boolean;
  recurringDays?: number;
  parentReminderId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExpenseType {
  _id?: string;
  key?: string;
  name: string;
  description?: string;
  category: 'accommodation' | 'transport' | 'food' | 'activities' | 'staff' | 'utilities' | 'general';
  defaultCurrency?: string;
  defaultAmount?: number;
  isActive?: boolean;
  seedManaged?: boolean;
  seedSource?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RetreatExpense {
  paymentReconciliation?: ReferralPaymentReconciliation;
  medicalObligationId?: string;
  medicalPayment?: Record<string, any>;
  medicalFeeExclusion?: Record<string, any>;
  _id?: string;
  expenseKind?: 'planned' | 'actual';
  retreatId?: string | Retreat;
  expenseTypeId: string | ExpenseType;
  amount: number;
  usd_amount?: number;
  currency: 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP';
  description?: string;
  vendor?: string;
  paymentMethod?: 'card' | 'cash' | 'bank_transfer' | 'other';
  paymentAccount?: string;
  notes?: string;
  receiptS3Key?: string;
  receiptFileName?: string;
  receiptMimeType?: string;
  receiptUploadedAt?: string;
  expenseDate: Date | string;
  status: 'planned' | 'pending' | 'approved' | 'paid' | 'rejected';
  isAutoGenerated?: boolean;
  referralId?: string | Referral;
  receiptNumber?: string;
  referralPayoutGroupKey?: string;
  tags?: string[];
  referralPayment?: { manualFx?: { source: string; quotedAt: string; usdAmount: number; originalCurrency: string; originalTotal: number; effectiveRate: number }; referralId?: string; retreatId?: string; retreatCode?: string; referralName?: string; referralCode?: string; recordedBy?: string; recordedAt?: string; originalAmount?: number; voidedAt?: string; voidReason?: string; voidedBy?: string };
  referralPayoutItems?: Array<{
    payoutAmount?: number; payoutCurrency?: string; exchangeRate?: number; exchangeRateDate?: string; exchangeRateSource?: string; exchangeRateQuotedAt?: string; paymentDate?: string;
    bookingId: string;
    clientId: string;
    referralId: string;
    bookingNumber?: number;
    clientDisplayId?: number;
    clientName?: string;
    commissionPercentage: number;
    bookingAmount: number;
    amount: number;
    currency: string;
  }>;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExpenseSummary {
  totalExpenses: number;
  totalExpensesUSD?: number;
  plannedExpenses?: number;
  plannedExpensesUSD?: number;
  actualExpenses?: number;
  actualExpensesUSD?: number;
  expensesByCategory: Record<string, number>;
  expensesByCategoryUSD?: Record<string, number>;
  expensesByStatus: Record<string, number>;
  expensesByStatusUSD?: Record<string, number>;
  expensesByCurrency: Record<string, number>;
  count: number;
}

export interface NonCashSettlement {
  description: string; quantity: number; unitValue: number; valuationNotes?: string;
}

export interface Payment {
  receiptUnallocated?: boolean;
  nonCashSettlement?: NonCashSettlement;
  sourceScratchpadId?: string | { _id: string; display_id?: number };

  _id?: string;
  receiptId?: string | PaymentReceipt;
  display_id?: number;
  clientId: string | Client;
  retreatId?: string | Retreat;
  paymentRequestId?: string | PaymentRequest;
  originalPaymentId?: string | Payment;
  bookingId?: string | RetreatClient; // Legacy - for backward compatibility
  bookingHash?: string; // New field - 20-character hash for linking to specific booking
  amount: number;
  usd_amount?: number;
  currency: 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP';
  bookingCurrency?: 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP';
  requestCurrency?: 'EUR' | 'PLN' | 'CZK' | 'USD' | 'GBP';
  requestCurrencyAmount?: number;
  requestCurrencyExchangeMode?: 'automatic' | 'manual';
  requestCurrencyExchangeSource?: string;
  requestCurrencyExchangeDate?: Date | string;
  requestCurrencyExchangeRate?: number;
  bookingCurrencyAmount?: number;
  bookingCurrencyExchangeSource?: string;
  bookingCurrencyExchangeDate?: Date | string;
  status: 'pending' | 'completed' | 'failed' | 'refunded';
  paymentMethod: 'bank_transfer' | 'card' | 'cash' | 'paypal' | 'crypto' | 'stripe' | 'wise' | 'revolut' | 'other';
  paymentType: 'deposit_non_refundable' | 'deposit_refundable' | 'regular_payment' | 'balance_payment' | 'refund' | 'adjustment' | 'currency_adjustment';
  description?: string;
  transactionId?: string;
  transactionReference?: string;
  allocationGroupId?: string;
  transactionTotalAmount?: number;
  payerName?: string;
  allocationCount?: number;
  allocationIndex?: number;
  paymentDate: Date | string;
  processedDate?: Date | string;
  refundedAmount?: number;
  refundedDate?: Date | string;
  notes?: string;
  isDeposit: boolean;
  isFinalPayment: boolean;
  isRefundable: boolean;
  exchangeRate?: number;
  amountInEUR?: number;
  processedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentReceipt {
  nonCashSettlement?: NonCashSettlement;
  allocationRevision?: number;
  splitProgress?: { availableAmount?: number; remainingAmount?: number; state: 'pending' | 'completed'; operationKey: string; sourcePaymentId: string; expectedRevision: number; allocations: { bookingId: string; amount: number }[] };

  pdfMetadata?: Record<string, { generatedAt: string; sha256: string; fileName: string }>;
  pdfGenerationFailed?: boolean;
  deliveryHistory?: Array<{ channel: string; status: string; at: string; to: string; actor?: string; allocationId: string }>;

  _id?: string;
  display_id?: number;
  paymentRequestId?: string | PaymentRequest;
  totalAmount: number;
  currency: 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP';
  usdAmount?: number;
  status: 'pending' | 'received' | 'failed' | 'refunded';
  paymentMethod: Payment['paymentMethod'];
  paymentType?: string;
  payerName?: string;
  transactionId?: string;
  transactionReference?: string;
  receivedDate: Date | string;
  description?: string;
  notes?: string;
  allocatedAmount: number;
  allocationCount: number;
  allocations?: Payment[];
  unallocatedAmount?: number;
  unallocatedPayment?: Payment;
  lastSentAt?: Date | string;
  lastSentTo?: string;
  sentCount?: number;
}

export interface PaymentSummary {
  nonCashCompletedByCurrency?: Record<string, number>;
  nonCashCompletedUSD?: number;
  totalPayments: number;
  totalPaymentsEUR: number;
  totalPaymentsUSD?: number;
  completedPayments: number;
  completedPaymentsEUR: number;
  completedPaymentsUSD?: number;
  pendingPayments: number;
  pendingPaymentsEUR: number;
  pendingPaymentsUSD?: number;
  refundedPayments: number;
  refundedPaymentsEUR: number;
  refundedPaymentsUSD?: number;
  paymentsByMethod: Record<string, number>;
  paymentsByStatus: Record<string, number>;
  depositsPaid: number;
  depositsEUR: number;
  depositsUSD?: number;
  finalPaymentsPaid: number;
  finalPaymentsEUR: number;
  finalPaymentsUSD?: number;
}

export interface ScreeningClient {
  _id?: string;
  screeningId?: string; // ISCZ-P-XXXX format ID

  // Basic Information
  firstName: string;
  lastName: string;
  phone: string;
  country: string;
  email?: string;
  age?: number;
  firstContactDate: Date | string;

  // Screening Status
  status?: 'initial' | 'in_progress' | 'completed' | 'approved' | 'rejected' | 'converted';
  priority?: 'low' | 'medium' | 'high' | 'urgent';

  // Motivation & Goals
  whySeekingIboga: string;
  whatToChange: string;
  previousPlantMedicines?: {
    ayahuasca?: boolean;
    marijuana?: boolean;
    psilocybin?: boolean;
    rappe?: boolean;
    other?: boolean;
    otherDetails?: string;
  };
  spiritualBackground?: string;

  // Personal History
  childhood?: string;
  traumaHistory?: string;
  mentalHealthHistory?: string;
  addictionHistory?: string;

  // Health Information
  heartConditions?: {
    ok?: boolean;
    na?: boolean;
    details?: string;
  } | string; // Keep string for backward compatibility
  liverConditions?: {
    ok?: boolean;
    na?: boolean;
    details?: string;
  } | string; // Keep string for backward compatibility
  asthmaConditions?: string;
  otherMedicalComplications?: string;
  bloodPressureIssues?: string;
  bloodPressureStatus?: 'higher' | 'normal' | 'lower' | string;
  bloodPressureValue?: string;
  seizureHistory?: string;
  psychoticEpisodes?: string;

  // Current Medications & Substances
  currentMedications?: {
    ssri?: boolean;
    antidepressants?: boolean;
    other?: boolean;
    otherDetails?: string;
    medications?: Array<{
      name: string;
      since: string;
      mgDaily: string;
      reason: string;
      frequency: string;
    }>;
  };
  recreationalDrugs?: string;
  vitaminsSupplements?: {
    vitaminD?: boolean;
    vitaminB12?: boolean;
    vitaminC?: boolean;
    omega3?: boolean;
    magnesium?: boolean;
    zinc?: boolean;
    iron?: boolean;
    probiotics?: boolean;
    multivitamin?: boolean;
    kratom?: boolean;
    creatine?: boolean;
    creatineFrequency?: string;
    creatineGrams?: string;
    other?: boolean;
    details?: string;
    otherDetails?: string;
  };
  alcoholConsumption?: string;
  alcoholSober?: boolean;
  alcoholUse?: {
    wine?: { selected?: boolean; frequency?: string; amount?: string };
    beer?: { selected?: boolean; frequency?: string; amount?: string };
    whiskey?: { selected?: boolean; frequency?: string; amount?: string };
    vodka?: { selected?: boolean; frequency?: string; amount?: string };
  };

  // Safety Considerations
  suicidalThoughts?: string;
  hospitalizations?: string;
  allergies?: string;
  medicalIssues?: string;

  // Administrative
  notes?: string;
  observations?: string;
  nzingoInsights?: string;
  followUpDate?: Date | string;
  screeningCompletedDate?: Date | string;
  rejectionReason?: string;
  convertedToClientId?: string;
  convertedDate?: Date | string;

  createdAt?: string;
  updatedAt?: string;
}

export interface Ceremony {
  _id?: string;
  retreatId?: string | Retreat | null;
  ceremonyNumber: number; // 1st, 2nd, 3rd ceremony etc.
  operationId?: string;
  numberHistory?: Array<{ from: number; to: number; at: string; actor: string; operationId: string }>;
  date: Date | string;
  startTime: string; // HH:MM format
  endTime: string; // HH:MM format
  realStartTime?: string; // HH:MM format
  realEndTime?: string; // HH:MM format

  // General ceremony notes
  majorNotes?: string;
  spiritualVerificationNotes?: string;
  ceremonyReport?: string;
  journeyedNotes?: string;
  complicationsNotes?: string;
  whatWentRightNotes?: string;
  whatWentWrongNotes?: string;
  lessonsLearnedNotes?: string;

  // Medical checks (done before ceremony)
  medicalChecksCompleted?: boolean;
  medicalAdvisorApproval?: boolean;
  medicalAdvisorNotes?: string;
  medicalAdvisorName?: string;
  readyChecklistItems?: Array<{
    id: string;
    label: string;
    kind: 'manual' | 'ekg' | 'bp';
  }>;

  status?: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  createdAt?: string;
  updatedAt?: string;
}

export interface CeremonyParticipant {
  _id?: string;
  ceremonyId: string;
  clientId: string;
  retreatId?: string | Retreat | null;
  position?: number;  // Seating position for ceremony

  // Pre-ceremony medical checks
  preCeremonyEkg?: {
    fileUrl?: string;
    fileName?: string;
    uploadedAt?: Date | string;
    approved?: boolean;
    notes?: string;
    reviewedBy?: string;
    reviewedAt?: Date | string;
  };

  preCeremonyBloodPressure?: {
    systolic?: number;
    diastolic?: number;
    pulse?: number;
    recordedAt?: Date | string;
    approved?: boolean;
    notes?: string;
    reviewedBy?: string;
    reviewedAt?: Date | string;
  };

  preCeremonyChecks?: Array<{
    id?: string;
    recordedAt?: Date | string;
    preCeremonyEkg?: {
      fileUrl?: string;
      fileName?: string;
      uploadedAt?: Date | string;
      approved?: boolean;
      notes?: string;
      reviewedBy?: string;
      reviewedAt?: Date | string;
    };
    preCeremonyBloodPressure?: {
      systolic?: number;
      diastolic?: number;
      pulse?: number;
      recordedAt?: Date | string;
      approved?: boolean;
      notes?: string;
      reviewedBy?: string;
      reviewedAt?: Date | string;
    };
    medicalClearance?: 'approved' | 'not_approved' | 'conditional' | 'pending';
    medicalClearanceNotes?: string;
  }>;

  postCeremonyEkg?: {
    fileUrl?: string;
    fileName?: string;
    uploadedAt?: Date | string;
    approved?: boolean;
    notes?: string;
    reviewedBy?: string;
    reviewedAt?: Date | string;
  };

  postCeremonyChecks?: Array<{
    id?: string;
    recordedAt?: Date | string;
    postCeremonyEkg?: {
      fileUrl?: string;
      fileName?: string;
      uploadedAt?: Date | string;
      approved?: boolean;
      notes?: string;
      reviewedBy?: string;
      reviewedAt?: Date | string;
    };
    notes?: string;
  }>;

  medicalClearance?: 'approved' | 'not_approved' | 'conditional' | 'pending';
  medicalClearanceNotes?: string;
  readyChecklist?: Array<{
    itemId: string;
    checked?: boolean;
    note?: string;
    updatedAt?: Date | string;
  }>;
  medicalGuidance?: Array<{
    itemId: string;
    value?: string;
    updatedAt?: Date | string;
  }>;

  // Ceremony participation details
  participated?: boolean;
  arrivalTime?: string; // HH:MM when client arrived

  // Medicine intake
  spoonsTaken?: number;
  previousSpoonsTotal?: number;
  firstSpoonTime?: string; // HH:MM
  additionalSpoons?: Array<{
    spoonNumber: number;
    time: string; // HH:MM
    amount?: 'full' | 'half' | 'quarter';
  }>;

  // Purging information
  purged?: boolean;
  purgeTime?: string; // HH:MM first purge
  purgeDetails?: string;

  eventLog?: Array<{
    id?: string;
    time: string;
    eventType: 'medicine' | 'purge' | 'launch' | 'abnormality' | 'note' | 'arrival' | 'departure';
    spoonCount?: number;
    spoonAmount?: 'full' | 'half' | 'quarter' | string;
    medicineForm?: 'spoon' | 'capsules' | 'tea' | 'other' | string;
    doseAmount?: string;
    severity?: 'low' | 'medium' | 'high' | 'urgent' | string;
    note?: string;
    recordedAt?: Date | string;
    recordedBy?: string;
  }>;

  // Individual notes
  individualNotes?: string;
  experienceNotes?: string;
  facilitatorObservations?: string;

  // Post ceremony
  departureTime?: string; // HH:MM when client left
  postCeremonyStatus?: 'good' | 'needs_support' | 'monitoring' | 'medical_attention';
  postCeremonyNotes?: string;

  createdAt?: string;
  updatedAt?: string;
}

export interface MedicalItem {
  _id?: string;
  display_id?: number;
  clientDisplayId?: number;
  clientName?: string;
  firstName?: string;
  lastName?: string;
  type: 'EKG' | 'Liver' | 'Question';
  image?: string; // URL or base64 image data
  files?: string[]; // Additional files (images, PDFs, documents)
  client_id: string;
  retreatId?: string;
  notes?: string;
  date_received?: Date | string;
  medadvisor_review_date?: Date | string;
  medadvisor_review_result?: 'OK' | 'caution' | 'NOT OK';
  medadvisor_review_notes?: string;
  source?: string;
  uploadedAt?: Date | string;
  generalNotes?: string;
  ekgStatus?: string;
  liverPanelStatus?: string;
  ekgAdvisorNotes?: string;
  liverPanelAdvisorNotes?: string;
  ekgReceivedDate?: Date | string;
  liverPanelReceivedDate?: Date | string;
  ekgSentToAdvisorDate?: Date | string;
  liverPanelSentToAdvisorDate?: Date | string;
  ekgFilePath?: string;
  ekgFileName?: string;
  ekgFileSize?: number;
  ekgS3Key?: string;
  ekgUploadedAt?: Date | string;
  ekgTestDate?: Date | string;
  ekgSource?: string;
  liverPanelFilePath?: string;
  liverPanelFileName?: string;
  liverPanelFileSize?: number;
  liverPanelS3Key?: string;
  liverPanelUploadedAt?: Date | string;
  liverPanelTestDate?: Date | string;
  liverPanelSource?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MedicalArtifact {
  _id?: string;
  display_id?: number;
  clientId: string | Client;
  clientDisplayId?: number;
  originalLanguage?: string;
  retreatId?: string | Retreat;
  bookingId?: string | RetreatClient;
  ceremonyId?: string;

  // New document categorization
  documentStage: 'entry' | 'pre_ceremony' | 'in_ceremony' | 'post_ceremony' | 'other' | 'additional';
  documentType: 'EKG' | 'BP' | 'meds' | 'questionnaire' | 'additional' | 'Liver' | 'Medications' | 'other';
  ceremonyNumber?: number; // Required for pre/in/post ceremony stages

  // Legacy fields (kept for backward compatibility)
  artifactType?:
    | 'ekg'
    | 'ceremony_ekg'
    | 'blood_pressure'
    | 'liver_panel'
    | 'medications_form'
    | 'medication_list'
    | 'questionnaire'
    | 'food_intake'
    | 'contract'
    | 'question'
    | 'other';
  contextType?: 'client' | 'booking' | 'ceremony';
  purpose?: 'paid_review' | 'booking_requirement' | 'pre_ceremony' | 'repeat_test' | 'correction' | 'general';

  title: string;
  description?: string;
  textContent?: string;
  data?: Record<string, any>;
  aiAssessment?: {
    status: 'ready' | 'failed';
    assessmentType: 'ekg' | 'liver_panel';
    extractedValues?: Array<{ label: string; value: string }>;
    missingOrUnreadable?: string[];
    potentialConcerns?: string[];
    disclaimer?: string;
    assessedAt?: Date | string;
    model?: string;
    error?: string;
  };
  files?: Array<{
    fileName?: string;
    filePath?: string;
    s3Key?: string;
    url?: string;
    thumbnailPath?: string;
    thumbnailS3Key?: string;
    thumbnailFileName?: string;
    thumbnailMimeType?: string;
    thumbnailSize?: number;
    thumbnailUrl?: string;
    mimeType?: string;
    size?: number;
    uploadedAt?: Date | string;
    language?: string;
    variant?: 'original' | 'english_translation';
    generatedBy?: string;
  }>;
  translation?: {
    sourceLanguage: string;
    targetLanguage: 'en';
    status: 'pending' | 'translating' | 'ready' | 'failed' | 'outdated';
    sourceVersion?: number;
    generatedAt?: Date | string;
    model?: string;
    items?: Array<{ key: string; label: string; value: string }>;
    disclaimer?: string;
    error?: string;
  };
  reviewerTranslations?: Array<{
    targetLanguage: string;
    sourceLanguage: string;
    status: 'translating' | 'ready' | 'failed';
    sourceVersion?: number;
    generatedAt?: Date | string;
    model?: string;
    items?: Array<{ key: string; label: string; value: string }>;
    disclaimer?: string;
    error?: string;
  }>;
  // Advisory only -- an AI opinion on whether the uploaded file actually
  // looks like what the uploader claimed. Never authoritative.
  classification?: {
    status: 'ok' | 'flagged' | 'skipped';
    claimedType?: string;
    detectedType?: string;
    confidence?: number;
    explanation?: string;
    model?: string;
    checkedAt?: Date | string;
  };
  receivedAt?: Date | string;
  source?: 'client_upload' | 'admin_upload' | 'email' | 'manual' | 'legacy';
  version?: number;
  replacesArtifactId?: string | MedicalArtifact;
  relatedArtifactId?: string | MedicalArtifact;

  // Review status and tracking
  reviewStatus?: 'pending' | 'under_review' | 'reviewed';
  latestReviewId?: string | MedicalReviewRequest;
  reviewHistory?: Array<{
    reviewId: string;
    reviewerId: string;
    reviewerName: string;
    decision: string;
    decisionDate: Date | string;
  }>;

  // Legacy status field
  status?: 'stored' | 'missing_file' | 'pending_review' | 'approved' | 'rejected' | 'needs_resubmission' | 'superseded' | 'voided';

  reviewFeeAmount?: number;
  reviewFeeCurrency?: 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP';
  reviewFeePaid?: boolean;
  tags?: string[];
  notes?: string;
  uploadedBy?: string;
  legacyMedicalTrackingId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type MedicalArtifactCreateInput = Partial<Omit<MedicalArtifact, '_id' | 'clientId' | 'artifactType' | 'title'>> & {
  clientId: string;
  artifactType: NonNullable<MedicalArtifact['artifactType']>;
  title: string;
  retreatId?: string;
  bookingId?: string;
  ceremonyId?: string;
  replacesArtifactId?: string;
  relatedArtifactId?: string;
  legacyMedicalTrackingId?: string;
};

export interface RetreatArtifactSubmissionRow {
  id: string;
  status: 'missing' | 'missing_file' | 'received';
  required: boolean;
  artifactType: NonNullable<MedicalArtifact['artifactType']>;
  documentStage: NonNullable<MedicalArtifact['documentStage']>;
  documentType?: MedicalArtifact['documentType'];
  label: string;
  bookingId: string;
  bookingNumber?: number;
  bookingStatus?: string;
  clientId: string;
  clientDisplayId?: number;
  clientName: string;
  clientEmail?: string;
  clientProfilePictureUrl?: string;
  clientProfilePictureS3Key?: string;
  clientProfilePictureFileUploadId?: string;
  retreatId: string;
  retreatCode?: string;
  retreatName?: string;
  artifactId?: string;
  artifactDisplayId?: number;
  artifactStatus?: string;
  receivedAt?: string;
  fileCount?: number;
  reviewRequestId?: string;
  reviewRequestDisplayId?: number;
  reviewStatus?: string;
  reviewDecision?: string;
  requestedAt?: string;
  reviewedAt?: string;
}

export interface RetreatArtifactSubmissionsResponse {
  retreat: {
    _id: string;
    code?: string;
    name?: string;
    startDate?: string;
    endDate?: string;
  } | null;
  totals: {
    bookings: number;
    rows: number;
    missing: number;
    missingFiles?: number;
    received: number;
  };
  rows: RetreatArtifactSubmissionRow[];
}

export interface FileUpload {
  _id?: string;
  fileHash: string;
  originalFileName: string;
  storedFileName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  documentKind: 'medical_tracking' | 'medical_artifact' | 'client_medical' | 'client_profile_picture' | 'retreat_document' | 'other';
  foreignKey: string;
  uploadedBy?: string;
  uploadedAt?: Date | string;
  isActive?: boolean;
  description?: string;
  tags?: string[];
  accessLevel?: 'public' | 'private' | 'restricted';
  expiresAt?: Date | string;
  checksumMD5?: string;
  section?: string;
  storage?: 'local' | 's3';
  bucket?: string;
  thumbnailPath?: string;
  thumbnailFileName?: string;
  thumbnailMimeType?: string;
  thumbnailSize?: number;
  thumbnailConfig?: {
    width?: number;
    height?: number;
  };
}

export interface MedicalReviewRequest {
  followUpRequired?: boolean;
  followUpUpdatedAt?: string;
  followUpUpdatedBy?: string;
  _id?: string;
  display_id?: number;
  bookingContext?: {id: string; number?: string | number};
  languages?: string[];
  originalLanguage?: string;
  reviewMethod?: 'whatsapp' | 'review_link' | 'direct';
  advisorAnswer?: {decision: string; notes: string; answeredAt: string; answeredBy: string; actorUserId: string; fileReviews?: any[]; wontDoReason?: string; wontDoNote?: string};
  advisorAnswerHistory?: Array<{decision: string; notes: string; answeredAt: string; answeredBy: string; actorUserId: string}>;
  advisorResponseMethod?: 'review_link' | 'whatsapp_reply';
  advisorHandoffHistory?: Array<{ action: string; method: string; at: string; actor: string; advisorId: string }>;
  advisorDeliveryStatus?: 'unsent' | 'sent';
  advisorSentAt?: string;
  advisorSentBy?: string;
  artifactReceivedAt?: string;
  artifactReceivedVia?: string;
  clientVisibleAdminNoteTranslations?: Record<string, { text: string; sourceLanguage?: string; translatedAt?: string; model?: string }>;

  // Medical artifact reference (NEW required field)
  medicalArtifactId: string | MedicalArtifact;

  // Artifact snapshot for context
  artifactSnapshot?: {
    clientId: string;
    clientName: string;
    retreatId?: string;
    retreatName?: string;
    documentStage: string;
    documentType: string;
    ceremonyNumber?: number;
    fileUrl?: string;
    fileName?: string;
    uploadDate?: Date | string;
    notes?: string;
  };

  // Review assignment
  medicalReviewerId: string;
  medicalReviewerName?: string;
  assignedBy: string;
  assignedByName?: string;
  assignedDate: Date | string;

  // Review decision (NEW structure)
  decision?: 'approved' | 'declined' | 'caution' | 'need_more_info' | 'other';
  decisionDate?: Date | string;

  // Review notes (REQUIRED field)
  reviewNotes: string;

  // Status tracking. PPVC-1095: not_sent/sent are the new pre-decision
  // stages ahead of pending (which is now specifically "advisor has
  // engaged"); the former WhatsApp-only awaiting_whatsapp value is
  // retired and folds into sent.
  status:
    | 'assigned'
    | 'in_progress'
    | 'not_sent'
    | 'sent'
    | 'pending'
    | 'in_review'
    | 'approved'
    | 'rejected'
    | 'caution'
    | 'needs_resubmission'
    | 'completed'
    | 'wont_do';

  // Additional metadata
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  dueDate?: Date | string;
  timeToComplete?: number; // In hours

  // Legacy fields (kept for backward compatibility)
  clientId?: string | Client;
  clientDisplayId?: number;
  retreatId?: string | Retreat;
  medicalReviewGroupId?: string | MedicalReviewGroup;
  bookingFlowItemId?: string | BookingFlowItem;
  medicalTrackingId?: string | MedicalItem | ClientMedical;
  artifactIds?: Array<string | MedicalArtifact>;
  documentStage?: MedicalArtifact['documentStage'];
  documentType?: MedicalArtifact['documentType'];
  ceremonyNumber?: number;
  attemptNumber?: number;
  requestType?:
    | 'ekg'
    | 'liver'
    | 'both'
    | 'ekg_review'
    | 'ceremony_ekg_review'
    | 'blood_pressure_review'
    | 'liver_panel_review'
    | 'medications_review'
    | 'questionnaire_review'
    | 'food_review'
    | 'medical_question'
    | 'general_clearance';
  requestedAt?: Date | string;
  requestedBy?: string;
  sentForReviewAt?: Date | string;
  notifyClientOnSubmission?: boolean;
  clientSubmissionNotificationSentAt?: Date | string;
  clientSubmissionNotificationKey?: string;
  clientNotificationCount?: number;
  requestedByUserId?: string | any;
  assignedTo?: string;
  assignedToUserId?: string | any;
  assignedToEmail?: string;
  accessTokenExpiresAt?: Date | string;
  lastNotificationSentAt?: Date | string;
  reviewedAt?: Date | string;
  reviewedBy?: string;
  reviewDecision?: 'OK' | 'caution' | 'more_info_needed' | 'NOT OK' | 'WONT_DO';
  wontDoReason?: 'duplicate' | 'not_relevant' | 'mistake' | 'no_longer_needed' | 'test_request' | 'other';
  wontDoNote?: string;
  reviewChannel?: 'internal' | 'whatsapp';
  whatsappStatus?: 'not_sent' | 'awaiting_response' | 'responded';
  whatsappAdvisorUserId?: string | any;
  whatsappSentAt?: Date | string;
  whatsappRespondedAt?: Date | string;
  whatsappDecision?: 'OK' | 'caution' | 'more_info_needed' | 'NOT OK' | 'WONT_DO';
  overallNotes?: string;
  medicalStaffNotes?: string;
  clientVisibleAdminNote?: string;
  clientVisibleAdminNoteUpdatedAt?: Date | string;
  clientVisibleAdminNoteUpdatedByUserId?: string | any;
  clientVisibleAdminNoteUpdatedBy?: string;
  fileReviews?: Array<{
    artifactId?: string;
    fileKey?: string;
    fileName?: string;
    decision?: 'OK' | 'caution' | 'more_info_needed' | 'NOT OK';
    notes?: string;
    reviewedAt?: Date | string;
    reviewedBy?: string;
  }>;
  decisionHistory?: Array<{
    actualActorName?: string;
    actualActorEmail?: string;
    actualActorUserId?: string;
    actualActorRole?: string;
    onBehalfOfUserId?: string;
    onBehalfOfName?: string;
    delegationReason?: string;
    accessType?: string;
    ipAddress?: string;
    userAgent?: string;

    status?: 'not_sent' | 'sent' | 'pending' | 'in_review' | 'approved' | 'rejected' | 'caution' | 'needs_resubmission' | 'completed';
    decision?: 'OK' | 'caution' | 'more_info_needed' | 'NOT OK';
    notes?: string;
    overallNotes?: string;
    medicalStaffNotes?: string;
    fileReviews?: MedicalReviewRequest['fileReviews'];
    reviewedAt?: Date | string;
    reviewedBy?: string;
    reviewedByUserId?: string | any;
    source?: string;
  }>;
  ekgReviewDecision?: 'OK' | 'caution' | 'NOT OK';
  ekgReviewNotes?: string;
  liverReviewDecision?: 'OK' | 'caution' | 'NOT OK';
  liverReviewNotes?: string;
  previousReviewRequestId?: string | MedicalReviewRequest;
  source?: string;
  sourceSnapshot?: Record<string, any>;
  sourceType?: string;
  sourceFileName?: string;
  sourceFileSize?: number;
  sourceFilePath?: string;
  sourceS3Key?: string;
  createdAt?: string;
  updatedAt?: string;
}

type MedicalReviewGroupUserRef = string | {
  _id?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  role?: string;
};

export interface MedicalReviewGroup {
  _id?: string;
  title: string;
  groupType?: 'retreat' | 'ceremony' | 'custom';
  retreatId?: string | Retreat;
  retreatName?: string;
  ceremonyNumber?: number;
  endDate?: string | Date;
  sortOrder?: number;
  reviewRequestIds?: string[];
  requests?: MedicalReviewRequest[];
  requestCount?: number;
  pendingCount?: number;
  reviewerUserId?: MedicalReviewGroupUserRef;
  reviewerName?: string;
  reviewerEmail?: string;
  createdByUserId?: MedicalReviewGroupUserRef;
  createdByName?: string;
  createdAt?: string | Date;
}

export interface BookingFlowTemplate {
  _id?: string;
  display_id?: number;
  retreatId?: string | Retreat | null;
  templateScope?: 'retreat' | 'global';
  applicableRetreatTypes?: string[];
  workflowStage?: 'potential' | 'screening' | 'payment' | 'conditional_booking' | 'contract' | 'questionnaire' | 'medical' | 'prep' | 'approved' | 'cancelled';
  key: string;
  title: string;
  description?: string;
  category: 'screening' | 'booking' | 'payment' | 'contract' | 'questionnaire' | 'medical' | 'dietary' | 'message' | 'access' | 'approval' | 'reminder' | 'other';
  stepType?: 'notification_sent' | 'request_sent' | 'submission_received' | 'review_requested' | 'review_completed' | 'payment_received' | 'internal_task';
  offsetDays: number;
  latestDaysBeforeRetreat?: number;
  deadlineBasis?: 'after_signup' | 'after_booking' | 'after_initial_payment' | 'before_retreat_start' | 'manual';
  active?: boolean;
  isBlocking?: boolean;
  order?: number;
  createsTask?: boolean;
  taskTitle?: string;
  taskPriority?: 'low' | 'medium' | 'high' | 'urgent';
  triggerType?: string;
  reviewRequired?: boolean;
  allowOneOnly?: boolean;
  readinessGroup?: string;
  readinessGroupColor?: string;
  expectedArtifact?: string;
  expectedDocumentStage?: string;
  expectedDocumentType?: string;
  expectedArtifactPurpose?: string;
  clientTagOnComplete?: string;
  autoCompleteOnArtifact?: boolean;
  autoCompleteStatus?: string;
  autoCompleteCondition?: 'manual' | 'matching_artifact' | 'balance_fully_paid';
  isRequirement?: boolean;
  requiredFromClient?: boolean;
  clientFacingName?: { en?: string; pl?: string; cz?: string };
  clientFacingDescription?: { en?: string; pl?: string; cz?: string };
  requirementType?: string;
  emailEnabled?: boolean;
  emailTemplateId?: string | EmailTemplate;
  actions?: BookingFlowAction[];
  reminderRules?: BookingReminderRule[];
  createdAt?: string;
  updatedAt?: string;
}

export interface BookingReminderRule {
  key: string;
  offsetDays: number;
  actionType: 'send_email' | 'create_staff_task';
  emailTemplateId?: string;
  taskTitle?: string;
  taskPriority?: 'low' | 'medium' | 'high' | 'urgent';
  active?: boolean;
  repeatEveryDays?: number;
  maxRepeats?: number;
  stopDaysBeforeRetreat?: number;
}

export interface BookingFlowAction {
  key: string;
  label: string;
  type: 'email' | 'whatsapp' | 'link' | 'manual' | 'upload' | 'link_mrr';
  active?: boolean;
  emailTemplateId?: string | EmailTemplate;
  urlTemplate?: string;
  statusAfterSuccess?: BookingFlowItem['status'];
  allowRepeat?: boolean;
  openComposer?: boolean;
  order?: number;
}

export interface BookingFlowItem {
  _id?: string;
  display_id?: number;
  bookingId: string | RetreatClient;
  clientId: string | Client;
  retreatId: string | Retreat;
  templateId?: string | BookingFlowTemplate;
  emailEnabled?: boolean;
  emailTemplateId?: string | EmailTemplate;
  actions?: BookingFlowAction[];
  automationPaused?: boolean;
  automationPausedAt?: Date | string;
  automationPauseReason?: string;
  automationResumeAt?: Date | string;
  emailSentEmailId?: string | SentEmail;
  key: string;
  title: string;
  description?: string;
  category: 'screening' | 'booking' | 'payment' | 'contract' | 'questionnaire' | 'medical' | 'dietary' | 'message' | 'access' | 'approval' | 'reminder' | 'other';
  offsetDays: number;
  dueDate?: Date | string | null;
  dueDateManuallyOverridden?: boolean;
  dueDateManuallyOverriddenAt?: Date | string;
  dueDateManuallyOverriddenByUserId?: string | any;
  status: 'pending' | 'sent' | 'received' | 'sent_for_review' | 'in_review' | 'reviewed' | 'approved' | 'caution' | 'rejected' | 'needs_resubmission' | 'completed' | 'blocked' | 'waived' | 'scheduled';
  isBlocking?: boolean;
  order?: number;
  source?: string;
  notes?: string;
  completedAt?: Date | string;
  sentAt?: Date | string;
  emailSentAt?: Date | string;
  receivedAt?: Date | string;
  documentRequestedAt?: Date | string;
  reviewedAt?: Date | string;
  reviewDecision?: 'OK' | 'caution' | 'more_info_needed' | 'NOT OK' | 'WONT_DO';
  reviewNotes?: string;
  reviewedBy?: string;
  approvedAt?: Date | string;
  assignedTo?: string;
  createdByUserId?: string | any;
  updatedByUserId?: string | any;
  metadata?: Record<string, any>;
  createdAt?: string;
  updatedAt?: string;
}

export interface BookingFlowActionLog {
  _id?: string;
  bookingFlowItemId: string | BookingFlowItem;
  bookingId: string | RetreatClient;
  clientId: string | Client;
  retreatId: string | Retreat;
  actionType: 'email_sent' | 'whatsapp' | 'link' | 'manual_mark' | 'artifact_received' | 'deadline_changed' | 'system_update' | 'other';
  actionKey?: string;
  actionLabel?: string;
  emailTemplateId?: string | EmailTemplate;
  sentEmailId?: string | SentEmail;
  statusBefore?: string;
  statusAfter?: string;
  performedByUserId?: string | any;
  performedByEmail?: string;
  performedAt?: string | Date;
  notes?: string;
  metadata?: Record<string, any>;
  createdAt?: string;
  updatedAt?: string;
}

export interface BookingFlowGate {
  key: string;
  label: string;
  satisfied: boolean;
  required: boolean;
  itemStatus?: string;
  note?: string;
}

export interface BookingFlowProgress {
  bookingId: string;
  bookingStatus: string;
  recommendedStatus: string;
  canApprove: boolean;
  blockedBy?: string[];
  gates: BookingFlowGate[];
}

export interface BookingDocumentType {
  _id?: string;
  builtIn?: boolean;
  key: string;
  label: string;
  description?: string;
  active?: boolean;
  order?: number;
  bookingFlowReceivedStepKey?: string;
  bookingFlowSentStepKey?: string;
  reviewRequired?: boolean;
  reviewRequestType?: MedicalReviewRequest['requestType'];
  libraryPlacement?: 'documents' | 'medical' | 'both';
  storeAsMedicalArtifact?: boolean;
  medicalArtifactType?: string;
  medicalDocumentStage?: string;
  medicalDocumentType?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BookingDocument {
  _id?: string;
  display_id?: number;
  bookingId: string | RetreatClient;
  clientId?: string | Client;
  retreatId?: string | Retreat;
  documentType: string;
  title: string;
  description?: string;
  status?: 'stored' | 'superseded' | 'deleted';
  receivedAt?: Date | string;
  bookingFlowItemId?: string | BookingFlowItem;
  files?: Array<{
    fileName?: string;
    originalFileName?: string;
    s3Key?: string;
    filePath?: string;
    url?: string;
    thumbnailS3Key?: string;
    thumbnailFileName?: string;
    thumbnailMimeType?: string;
    thumbnailSize?: number;
    thumbnailUrl?: string;
    mimeType?: string;
    size?: number;
    uploadedAt?: Date | string;
  }>;
  metadata?: Record<string, any> & {
    translation?: {
      sourceLanguage?: string;
      targetLanguage?: string;
      status?: 'pending' | 'translating' | 'ready' | 'failed';
      items?: Array<{ key: string; label: string; value: string }>;
      disclaimer?: string;
      generatedAt?: string;
      model?: string;
      error?: string;
    };
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface BookingDocumentContent {
  sourceLanguage: string;
  items: Array<{ key: string; label: string; value: string }>;
  submittedAt?: string;
  signedBy?: string;
}

export interface PaymentRequestLineItem {
  type: 'charge' | 'discount' | 'info';
  description: string;
  clientId?: string;
  bookingId?: string;
  clientName?: string;
  bookingLabel?: string;
  quantity?: number;
  unitPrice?: number;
  amount: number;
  discountType?: 'percentage' | 'fixed';
  discountPercent?: number;
  allocationAmount?: number;
}

export interface PaymentRequest {
  consentRequired?: boolean;
  participantBookings?: { clientId: string; bookingId: string | { _id: string; bookingNumber?: number }; amount: number; currency: string }[];
  context?: 'retreat' | 'standalone_service' | 'event';
  amountReceived?: number;
  amountOutstanding?: number;
  serviceDocument?: any;
  invoiceDocument?: any;
  baseBookingPrice?: number;
  _id?: string;
  display_id?: number;
  bookingId?: string;
  scheduleKey?: string;
  source?: 'manual' | 'booking_payment_plan';
  clientId: string;
  retreatId: string;
  bookingType?: BookingType;
  accommodationKey?: string;
  accommodationLabel?: string;
  roomType?: 'shared' | 'private' | 'private_ensuite' | 'unspecified';
  roomAdjustmentType?: 'none' | 'discount' | 'surcharge';
  roomAdjustmentAmount?: number;
  ceremonyId?: string | Ceremony;
  ceremonyNumber?: number;
  paymentDate: Date | string;
  paymentType: 'CSOB' | 'Paypal' | 'Revolut' | 'Wise' | 'Cash' | 'Other';
  fullPriceQuote: number;
  amountPaid: number;
  usd_amount?: number;
  fullPriceUsdAmount?: number;
  currency: 'CZK' | 'EUR' | 'PLN' | 'USD' | 'GBP';
  note?: string;
  status: 'pending' | 'sent' | 'paid' | 'overdue' | 'cancelled';
  invoiceNumber?: string;
  publicHash?: string;
  dueDate?: Date | string;
  paidDate?: Date | string;
  sentAt?: Date | string;
  lastReminderAt?: Date | string;
  remindersSent?: number;
  isUrgent?: boolean;
  cancellationReason?: string;
  cancelledAt?: Date | string;
  cancelledBy?: string;
  paymentInstructions?: string;
  revolutPaymentLink?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  requestDate?: Date | string;
  requestType?: 'deposit' | 'balance' | 'payment' | 'installment' | 'full_payment' | 'additional';
  requestedAmount?: number;
  lineItems?: PaymentRequestLineItem[];
  subtotal?: number;
  discountTotal?: number;
  fullPrice?: number;
  notes?: string;
  paymentId?: string | Payment;
  receiptId?: string | PaymentReceipt;
  sentToClient?: boolean;
  clientNotified?: Date | string;
  lastReminderDate?: Date | string;
  linkedPaymentRequestId?: string | PaymentRequest;
}

export interface MailSettings {
  provider?: 'gmail';
  connected?: boolean;
  senderName?: string;
  senderEmail?: string;
  replyTo?: string;
  autoCcEnabled?: boolean;
  autoCcEmail?: string;
  automatedBookingRemindersEnabled?: boolean;
  automationEnvironmentKillSwitch?: boolean;
  clientMedicalReviewEmailsEnabled?: boolean;
  clientMedicalSubmittedEmailsEnabled?: boolean;
  clientMedicalApprovedEmailsEnabled?: boolean;
  clientMedicalNeedsInfoEmailsEnabled?: boolean;
  clientMedicalDeclinedEmailsEnabled?: boolean;
  medicalReviewInternalNotificationsEnabled?: boolean;
  medicalReviewEmailTestMode?: boolean;
  medicalReviewEmailTestRecipient?: string;
  medicalReviewClientCcEnabled?: boolean;
  medicalReviewClientCcEmail?: string;
  medicalReviewApprovedTemplates?: Record<string, { subject: string; body: string }>;
  medicalReviewSubmittedTemplates?: Record<string, { subject: string; body: string }>;
  medicalReviewNeedsInfoTemplates?: Record<string, { subject: string; body: string }>;
  medicalReviewDeclinedTemplates?: Record<string, { subject: string; body: string }>;
  gmailUserEmail?: string;
  gmailAccountName?: string;
  scopes?: string[];
  tokenExpiry?: string | Date;
  lastConnectedAt?: string | Date;
  lastTestAt?: string | Date;
  lastError?: string;
  oauthConfigured?: boolean;
  authUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface EmailTemplate {
  _id?: string;
  display_id?: number;
  name: string;
  description?: string;
  subject: string;
  bodyText: string;
  bodyHtml?: string;
  category?: string;
  templateKey?: string;
  language?: string;
  bookingFlowStepKey?: string;
  bookingFlowStepKeys?: string[];
  bookingFlowStatusOnSend?: 'pending' | 'sent' | 'received' | 'completed' | 'approved' | 'waived' | string;
  active?: boolean;
  notes?: string;
  tags?: string;
  attachmentAssetIds?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface EmailAsset {
  _id?: string;
  name: string;
  key: string;
  language: string;
  fileName: string;
  mimeType?: string;
  assetType?: 'attachment' | 'image';
  size?: number;
  active?: boolean;
}

export interface BloodPressureReading {
  _id?: string;
  clientId: string | Client;
  systolic: number;
  diastolic: number;
  pulse?: number;
  recordedAt: string;
  notes?: string;
  source?: 'ibogaready' | 'admin';
  createdAt?: string;
}

export interface EmailTemplateSeedOption {
  key: string;
  name: string;
  subject?: string;
  category?: string;
  templateKey?: string;
  language?: string;
  bookingFlowStepKey?: string;
  bookingFlowStepKeys?: string[];
  bookingFlowStatusOnSend?: string;
  description?: string;
  active?: boolean;
}

export interface SentEmail {
  safetyRedirected?: boolean;
  intendedRecipients?: { to: string[]; cc: string[]; bcc: string[] };
  _id?: string;
  display_id?: number;
  templateId?: string | EmailTemplate;
  templateName?: string;
  subject: string;
  bodyText: string;
  bodyHtml?: string;
  attachments?: Array<{
    fileName: string;
    mimeType?: string;
    size?: number;
  }>;
  bookingFlowUpdates?: Array<{ stepKey: string; statusBefore?: string; statusAfter: string; bookingFlowItemId?: string }>;
  to: string[];
  cc?: string[];
  bcc?: string[];
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
  bookingFlowStepKey?: string;
  bookingFlowStatusOnSend?: string;
  provider?: string;
  status?: 'queued' | 'sent' | 'failed' | 'draft';
  gmailMessageId?: string;
  clientId?: string | Client;
  retreatId?: string | Retreat;
  bookingId?: string | RetreatClient;
  clientDisplayId?: number;
  relatedEntityType?: string;
  relatedEntityId?: string;
  errorMessage?: string;
  sentAt?: string | Date;
  createdBy?: string;
  variablesSnapshot?: Record<string, any>;
  createdAt?: string;
  updatedAt?: string;
}

export interface InboundEmail {
  _id?: string;
  gmailMessageId: string;
  threadId: string;
  historyId?: string;
  status: 'received' | 'processed' | 'ignored' | 'task_created' | 'needs_review' | 'error';
  accountEmail?: string;
  fromName?: string;
  fromEmail?: string;
  to?: string[];
  cc?: string[];
  subject?: string;
  snippet?: string;
  bodyText?: string;
  bodyHtml?: string;
  receivedAt?: string | Date;
  headers?: Record<string, string>;
  aiClassification?: {
    taskNeeded?: boolean;
    needsReview?: boolean;
    taskTitle?: string;
    taskDescription?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    dueDate?: string | null;
    category?: string;
    reason?: string;
    tags?: string[];
    manualOverride?: boolean;
    [key: string]: any;
  };
  linkedClientId?: string | Client;
  linkedContactId?: string | any;
  createdTaskId?: string | any;
  errorMessage?: string;
  processedAt?: string | Date;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExpenseReceiptItemization {
  status: 'not_started' | 'processing' | 'completed' | 'failed';
  error: string;
  startedAt?: string | null;
  itemizedAt?: string | null;
  summary: { currency: string | null; paymentMethod: string | null; totalAmount: number | null; taxAmount: number | null; itemTotal: number; warnings: string[] } | null;
  items: Array<{ _id: string; name: string; quantity: number | null; unitPrice: number | null; amount: number; taxAmount: number | null; taxRate: number | null; currency: string | null; paymentMethod: string | null }>;
}
