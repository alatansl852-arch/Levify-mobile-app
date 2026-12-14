import React, { useState, useEffect } from 'react';
import {
  View, StyleSheet, ScrollView, TouchableOpacity,
  Modal, FlatList, TextInput as RNTextInput, Image, Keyboard,
} from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { Calendar, DateData } from 'react-native-calendars';
import { useAuth } from '../../contexts/AuthContext';
import { leaveRequestAPI, profileAPI, LeaveEligibility } from '../../services/apiService';
import { computeMonetizationValue, MONETIZATION_CF } from '../../services/salary-utils';
import { LEAVE_GUIDE, MONETIZATION_GUIDE, MONETIZATION_MONTHS } from '../../services/leave-guide';
import Toast from 'react-native-toast-message';

const PRIMARY = '#7C2D3A';
const BORDER = '#E5E7EB';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // keep in sync with backend multer limit
const MAX_DIMENSION = 1600;

async function compressImageForUpload(uri: string): Promise<{ uri: string; size: number }> {
  let quality = 0.8;
  let result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: MAX_DIMENSION } }],
    { compress: quality, format: ImageManipulator.SaveFormat.JPEG }
  );
  let fileInfo = await FileSystem.getInfoAsync(result.uri);
  while (fileInfo.exists && fileInfo.size && fileInfo.size > MAX_FILE_SIZE_BYTES && quality > 0.3) {
    quality -= 0.15;
    result = await ImageManipulator.manipulateAsync(result.uri, [], { compress: quality, format: ImageManipulator.SaveFormat.JPEG });
    fileInfo = await FileSystem.getInfoAsync(result.uri);
  }
  return { uri: result.uri, size: fileInfo.exists && fileInfo.size ? fileInfo.size : 0 };
}

const LEAVE_GROUPS = [
  { label: 'Regular Leave', items: ['Vacation Leave', 'Mandatory/Forced Leave', 'Sick Leave', 'Special Privilege Leave'] },
  { label: 'Special Leave', items: ['Maternity Leave', 'Paternity Leave', 'Solo Parent Leave', 'Study Leave', 'VAWC Leave', 'Rehabilitation Leave', 'Special Emergency Leave', 'Adoption Leave', 'Calamity Leave'] },
  { label: 'Other', items: ['Terminal Leave', 'Other'] },
];

const LEAVE_TYPE_DURATION_LABELS: Record<string, string> = {
  'Vacation Leave': '5 days notice',
  'Sick Leave': 'upon return',
  'Special Privilege Leave': '3 days',
  'Mandatory/Forced Leave': '5 days',
  'Maternity Leave': '105 days',
  'Paternity Leave': '7 days',
  'Solo Parent Leave': '7 days',
  'Study Leave': '6 months',
  'VAWC Leave': '10 days',
  'Rehabilitation Leave': '6 months',
  'Special Emergency Leave': '5 days',
  'Calamity Leave': '5 days',
  'Adoption Leave': '60 / 7 days',
  'Terminal Leave': '—',
  'Other': '—',
};

interface LeaveDateRule {
  minAdvanceDays?: number;
  maxDurationDays?: number;
  maxInWorkingDays?: boolean;
  allowRetroactive?: boolean;
  note: string;
}

const defaultRule: LeaveDateRule = { allowRetroactive: false, note: '' };

const leaveDateRules: Record<string, LeaveDateRule> = {
  'Vacation Leave': { minAdvanceDays: 5, allowRetroactive: false, note: 'File at least 5 days before your start date, whenever possible.' },
  'Sick Leave': { allowRetroactive: true, note: 'File immediately upon your return, or in advance. A medical certificate is required if filed in advance, or if the leave exceeds 5 days.' },
  'Special Privilege Leave': { minAdvanceDays: 7, maxDurationDays: 3, maxInWorkingDays: true, allowRetroactive: false, note: 'File at least 1 week before availment. Maximum of 3 working days.' },
  'Mandatory/Forced Leave': { maxDurationDays: 5, maxInWorkingDays: true, allowRetroactive: false, note: 'Mandatory 5-day annual vacation leave, scheduled within the year.' },
  'Maternity Leave': { maxDurationDays: 105, allowRetroactive: false, note: 'Up to 105 days. Attach your clearance and medical certificate.' },
  'Paternity Leave': { maxDurationDays: 7, maxInWorkingDays: true, allowRetroactive: false, note: 'Up to 7 working days. Requires proof of child’s delivery and marriage contract.' },
  'Solo Parent Leave': { minAdvanceDays: 5, maxDurationDays: 7, maxInWorkingDays: true, allowRetroactive: false, note: 'File at least 5 days in advance, with updated Solo Parent ID. Up to 7 working days.' },
  'Study Leave': { maxDurationDays: 180, allowRetroactive: false, note: 'Up to 6 months. Attach the Dean’s recommendation and your letter of intent.' },
  'VAWC Leave': { maxDurationDays: 10, maxInWorkingDays: true, allowRetroactive: true, note: 'Up to 10 working days. May be filed in advance or immediately upon your return.' },
  'Rehabilitation Leave': { maxDurationDays: 180, allowRetroactive: false, note: 'Up to 6 months. File within 1 week of the accident, unless a longer period is warranted.' },
  'Special Emergency Leave': { maxDurationDays: 5, maxInWorkingDays: true, allowRetroactive: false, note: 'Up to 5 working days (straight or staggered) within 30 days of the calamity.' },
  'Calamity Leave': { maxDurationDays: 5, maxInWorkingDays: true, allowRetroactive: false, note: 'Up to 5 working days (straight or staggered) within 30 days of the calamity.' },
  'Adoption Leave': { allowRetroactive: false, note: 'Requires an authenticated Pre-Adoptive Placement Authority (DSWD).' },
  'Terminal Leave': { allowRetroactive: false, note: 'Requires proof of resignation, retirement, or separation from service.' },
  'Other': { allowRetroactive: true, note: '' },
};

const ROLE_LABELS: Record<string, string> = { hr: 'HR', ovcaa: 'OVCAA', ovcaf: 'OVCAF' };
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const toDateString = (d: Date) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const parseLocalDate = (dateStr: string): Date => {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const prettyDate = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const addDaysToDateString = (dateStr: string, days: number) => {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return toDateString(d);
};

const isWorkingDay = (date: Date, isFaculty: boolean): boolean => {
  const day = date.getDay();
  if (day === 0) return false;
  if (day === 6) return isFaculty;
  return true;
};

const calculateWorkingDays = (startDateStr: string, endDateStr: string, isFaculty: boolean): number => {
  if (!startDateStr || !endDateStr) return 0;
  const start = parseLocalDate(startDateStr);
  const end = parseLocalDate(endDateStr);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return 0;
  let count = 0;
  const current = new Date(start);
  while (current <= end) {
    if (isWorkingDay(current, isFaculty)) count++;
    current.setDate(current.getDate() + 1);
  }
  return count;
};

const nthWorkingDayFrom = (startStr: string, n: number, isFaculty: boolean): string => {
  const d = parseLocalDate(startStr);
  let count = isWorkingDay(d, isFaculty) ? 1 : 0;
  while (count < n) {
    d.setDate(d.getDate() + 1);
    if (isWorkingDay(d, isFaculty)) count++;
  }
  return toDateString(d);
};

const formatPeso = (amount: number): string => {
  const fixed = (Number(amount) || 0).toFixed(2);
  const [whole, decimals] = fixed.split('.');
  return `₱${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decimals}`;
};

/** One label/value line inside the confirmation modal. */
function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.reviewRow}>
      <Text style={styles.reviewLabel}>{label}</Text>
      <Text style={styles.reviewValue}>{value}</Text>
    </View>
  );
}

export default function ApplyLeaveScreen({ navigation }: any) {
  const { user } = useAuth();

  const [leaveType, setLeaveType] = useState('');
  const [otherLeaveType, setOtherLeaveType] = useState('');
  const [leaveLocation, setLeaveLocation] = useState<'within_ph' | 'abroad'>('within_ph');
  const [abroadDetails, setAbroadDetails] = useState('');
  const [patientType, setPatientType] = useState<'' | 'In Hospital' | 'Out Patient'>('');
  const [sickDetails, setSickDetails] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [monetizeCredits, setMonetizeCredits] = useState(false);
  const [monetizationVlDays, setMonetizationVlDays] = useState('');
  const [monetizationSlDays, setMonetizationSlDays] = useState('');
  const [balanceVl, setBalanceVl] = useState<number | null>(null);
  const [balanceSl, setBalanceSl] = useState<number | null>(null);
  const [monthlySalary, setMonthlySalary] = useState<number | null>(null);
  const [profileEmployeeType, setProfileEmployeeType] = useState('');
  const [eligibility, setEligibility] = useState<LeaveEligibility | null>(null);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [guideVisible, setGuideVisible] = useState(false);
  const [guideExpanded, setGuideExpanded] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'start' | 'end' | null>(null);

  // Double confirmation
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [hasConfirmed, setHasConfirmed] = useState(false);

  const employeeTypeValue = (eligibility?.employee_type || profileEmployeeType || (user as any)?.employeeType || '').toLowerCase();
  const isFaculty = eligibility ? eligibility.is_faculty : (employeeTypeValue === 'faculty' || employeeTypeValue === 'teaching');
  const blockedKeys = eligibility?.blocked_types ?? [];
  const isBlocked = (label: string) => blockedKeys.includes(LEAVE_GUIDE[label]?.key ?? '');

  const hasLocation = leaveType === 'Vacation Leave' || leaveType === 'Special Privilege Leave';
  const guide = leaveType ? LEAVE_GUIDE[leaveType] : undefined;
  const requiredUploads = guide?.requiredUploads ?? [];
  const dateRule = leaveType ? (leaveDateRules[leaveType] ?? defaultRule) : defaultRule;

  let leaveDetails = '';
  if (hasLocation && leaveLocation === 'abroad') leaveDetails = abroadDetails.trim();
  else if (leaveType === 'Sick Leave') leaveDetails = [patientType, sickDetails.trim()].filter(Boolean).join(': ');

  const finalLeaveType = leaveType === 'Other' ? otherLeaveType.trim() : leaveType;

  const todayStr = toDateString(new Date());
  const minStartDate = dateRule.allowRetroactive
    ? undefined
    : dateRule.minAdvanceDays
      ? addDaysToDateString(todayStr, dateRule.minAdvanceDays)
      : todayStr;

  const numberOfDays = startDate && endDate ? calculateWorkingDays(startDate, endDate, isFaculty) : 0;
  const daysCount = numberOfDays > 0 ? String(numberOfDays) : '';
  const calendarDays = startDate && endDate
    ? Math.round((parseLocalDate(endDate).getTime() - parseLocalDate(startDate).getTime()) / 86400000) + 1
    : 0;
  const isWeekendOnlyRange = !!startDate && !!endDate && numberOfDays === 0;
  const countedDays = dateRule.maxInWorkingDays ? numberOfDays : calendarDays;
  const durationUnit = dateRule.maxInWorkingDays ? 'working' : 'calendar';

  const monetizationOpen = eligibility ? eligibility.monetization.open : MONETIZATION_MONTHS.includes(new Date().getMonth() + 1);
  const monetizationMonthsText = (eligibility?.monetization.months ?? MONETIZATION_MONTHS).map((m) => MONTH_NAMES[m - 1]).join(' and ');
  const approvalFlowText = (eligibility?.approval_chain ?? (isFaculty ? ['hr', 'ovcaa', 'ovcaf'] : ['hr', 'ovcaf']))
    .map((r) => ROLE_LABELS[r] ?? r.toUpperCase()).join(' → ');

  const getMaxEndDate = (start: string): string | undefined => {
    if (!dateRule.maxDurationDays || !start) return undefined;
    return dateRule.maxInWorkingDays
      ? nthWorkingDayFrom(start, dateRule.maxDurationDays, isFaculty)
      : addDaysToDateString(start, dateRule.maxDurationDays - 1);
  };

  useEffect(() => {
    setStartDate('');
    setEndDate('');
    setLeaveLocation('within_ph');
    setAbroadDetails('');
    setPatientType('');
    setSickDetails('');
  }, [leaveType]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [res, elig] = await Promise.all([profileAPI.getProfile(), profileAPI.getEligibility()]);
        if (cancelled) return;
        if (elig) setEligibility(elig);
        if (!res?.success || !res.profile) return;
        const p = res.profile;
        setBalanceVl(p.leave_balances?.vacation ?? null);
        setBalanceSl(p.leave_balances?.sick ?? null);
        setProfileEmployeeType(p.employee_type ?? '');
        let salary = Number(elig?.monthly_salary ?? p.monthly_salary) || 0;
        if (!salary) salary = (await profileAPI.getMonthlySalary(p.employee_id)) ?? 0;
        if (!cancelled) setMonthlySalary(salary > 0 ? salary : null);
      } catch (error) {
        console.log('Could not load profile for Apply Leave:', error);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Drop a selection that's no longer allowed once eligibility loads.
  useEffect(() => {
    if (leaveType && isBlocked(leaveType)) setLeaveType('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligibility]);

  useEffect(() => {
    if (!monetizationOpen && monetizeCredits) {
      setMonetizeCredits(false);
      setMonetizationVlDays('');
      setMonetizationSlDays('');
    }
  }, [monetizationOpen, monetizeCredits]);

  const hasSalaryData = !!monthlySalary && monthlySalary > 0;
  const vlDays = parseFloat(monetizationVlDays) || 0;
  const slDays = parseFloat(monetizationSlDays) || 0;
  const totalMonetizationDays = monetizeCredits ? vlDays + slDays : 0;
  const estimatedAmount = totalMonetizationDays > 0 ? computeMonetizationValue(monthlySalary, totalMonetizationDays) : 0;

  const handleSelectLeaveType = (type: string) => {
    setLeaveType(type);
    setOtherLeaveType('');
    setDropdownVisible(false);
  };

  const openStartPicker = () => setPickerTarget('start');
  const openEndPicker = () => setPickerTarget('end');
  const closePicker = () => setPickerTarget(null);

  const handleStartDateChange = (value: string) => {
    setStartDate(value);
    if (endDate) {
      const newMaxEnd = getMaxEndDate(value);
      if (endDate < value || (newMaxEnd && endDate > newMaxEnd)) setEndDate('');
    }
  };

  const handleDayPress = (day: DateData) => {
    if (pickerTarget === 'start') handleStartDateChange(day.dateString);
    else if (pickerTarget === 'end') setEndDate(day.dateString);
    closePicker();
  };

  const getMarkedDates = () => {
    const marks: Record<string, any> = {};
    const selected = pickerTarget === 'start' ? startDate : pickerTarget === 'end' ? endDate : '';
    if (selected) marks[selected] = { selected: true, selectedColor: PRIMARY, selectedTextColor: '#fff' };
    return marks;
  };

  const handlePickFiles = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Toast.show({ type: 'error', text1: 'Permission Denied', text2: 'Please allow access to your photos in Settings' });
        return;
      }
      if (attachments.length >= 5) {
        Toast.show({ type: 'error', text1: 'Too Many Files', text2: 'Maximum 5 files allowed' });
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 1,
        selectionLimit: 5 - attachments.length,
      });
      if (result.canceled || !result.assets) return;
      if (attachments.length + result.assets.length > 5) {
        Toast.show({ type: 'error', text1: 'Too Many Files', text2: 'Maximum 5 files allowed' });
        return;
      }
      setCompressing(true);
      try {
        const compressedFiles = await Promise.all(
          result.assets.map(async (asset) => {
            const { uri, size } = await compressImageForUpload(asset.uri);
            return { uri, name: asset.fileName || `photo_${Date.now()}.jpg`, size, mimeType: 'image/jpeg' };
          })
        );
        setAttachments((prev) => [...prev, ...compressedFiles]);
        Toast.show({ type: 'success', text1: 'Photos Added', text2: `${compressedFiles.length} photo(s) added` });
      } catch (compressError) {
        console.log('Compression error:', compressError);
        Toast.show({ type: 'error', text1: 'Error', text2: 'Failed to process photo(s). Please try again.' });
      } finally {
        setCompressing(false);
      }
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Failed to open photo library' });
      setCompressing(false);
    }
  };

  const fail = (text1: string, text2: string) => {
    Toast.show({ type: 'error', text1, text2 });
    return false;
  };

  const validateForm = (): boolean => {
    if (!leaveType) return fail('Missing Field', 'Please select a leave type');
    if (isBlocked(leaveType)) return fail('Not Available', `${leaveType} is not available for your account`);
    if (!startDate) return fail('Missing Field', 'Please select a start date');
    if (!endDate) return fail('Missing Field', 'Please select an end date');

    const start = parseLocalDate(startDate);
    const end = parseLocalDate(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return fail('Invalid Date', 'Please select valid dates');
    if (end < start) return fail('Invalid Date Range', 'End date must be after start date');

    if (!isWorkingDay(start, isFaculty) || !isWorkingDay(end, isFaculty)) {
      return fail('Invalid Date Selected', isFaculty
        ? 'Sundays are non-working days. Please choose a different date.'
        : 'Saturdays and Sundays are non-working days. Please choose a different date.');
    }
    if (numberOfDays <= 0) return fail('No Working Days', 'Selected dates contain no working days.');
    if (!reason.trim()) return fail('Missing Field', 'Please enter reason for leave');
    if (leaveType === 'Other' && !otherLeaveType.trim()) return fail('Missing Field', 'Please specify the leave type');
    if (hasLocation && leaveLocation === 'abroad' && !abroadDetails.trim()) return fail('Missing Field', 'Please specify where abroad you will go');

    if (!dateRule.allowRetroactive && minStartDate && startDate < minStartDate) {
      return fail('Advance Notice Required', dateRule.minAdvanceDays
        ? `${leaveType} must be filed at least ${dateRule.minAdvanceDays} day(s) before the start date.`
        : `${leaveType} cannot be backdated.`);
    }
    if (dateRule.maxDurationDays && countedDays > dateRule.maxDurationDays) {
      return fail('Duration Exceeds Limit', `${leaveType} is limited to ${dateRule.maxDurationDays} ${dateRule.maxInWorkingDays ? 'working ' : ''}day(s). You selected ${countedDays}.`);
    }
    if (requiredUploads.length > 0 && attachments.length < requiredUploads.length) {
      return fail('Missing Documents', `Attach ${requiredUploads.join(' and ')} (${requiredUploads.length} photos).`);
    }
    if (monetizeCredits) {
      if (!monetizationOpen) return fail('Monetization Closed', `Only available in ${monetizationMonthsText}.`);
      if (vlDays < 0 || slDays < 0 || vlDays + slDays <= 0) return fail('Invalid Days', 'Enter the number of VL or SL days to monetize');
      if (balanceVl !== null && vlDays > balanceVl) return fail('Not Enough VL Credits', `You can monetize at most ${balanceVl.toFixed(2)} VL day(s).`);
      if (balanceSl !== null && slDays > balanceSl) return fail('Not Enough SL Credits', `You can monetize at most ${balanceSl.toFixed(2)} SL day(s).`);
    }
    return true;
  };

  // Step 1: validate the form, then open the confirmation modal. Nothing is sent yet.
  const handleSubmit = () => {
    Keyboard.dismiss();
    if (!validateForm()) return;
    setHasConfirmed(false);
    setConfirmVisible(true);
  };

  // Step 2: the user ticked the box and pressed the final button.
  const submitApplication = async () => {
    if (!hasConfirmed || loading) return;
    setLoading(true);
    try {
      const response = await leaveRequestAPI.applyLeave({
        leave_type: finalLeaveType,
        leave_type_key: LEAVE_GUIDE[leaveType]?.key,
        leave_location: leaveLocation,
        leave_details: leaveDetails,
        date_from: startDate,
        date_to: endDate,
        days_count: numberOfDays,
        reason: reason.trim(),
        monetize_credits: monetizeCredits,
        monetize_days: monetizeCredits ? totalMonetizationDays : undefined,
        monetization_vl_days: monetizeCredits ? vlDays : 0,
        monetization_sl_days: monetizeCredits ? slDays : 0,
        commutation_requested: false,
        attachments: attachments.map((file) => ({ uri: file.uri, name: file.name, type: file.mimeType })),
      });

      // Close the modal first so the toast is not hidden behind it.
      setConfirmVisible(false);

      if (response.success) {
        Toast.show({ type: 'success', text1: 'Submitted', text2: 'Leave application submitted' });
        setLeaveType('');
        setOtherLeaveType('');
        setReason('');
        setMonetizeCredits(false);
        setMonetizationVlDays('');
        setMonetizationSlDays('');
        setAttachments([]);
        setTimeout(() => navigation.navigate('Main'), 1500);
      } else {
        Toast.show({ type: 'error', text1: 'Submission Failed', text2: response.message || 'Please try again' });
      }
    } catch (error: any) {
      setConfirmVisible(false);
      Toast.show({ type: 'error', text1: 'Error', text2: error.message || 'Failed to submit application' });
    } finally {
      setLoading(false);
    }
  };

  const closeConfirm = () => {
    if (!loading) setConfirmVisible(false);
  };

  const minEndDate = startDate || minStartDate;
  const maxEndDate = getMaxEndDate(startDate);
  const calendarMinDate = pickerTarget === 'end' ? minEndDate : minStartDate;
  const calendarMaxDate = pickerTarget === 'end' ? maxEndDate : undefined;
  const calendarCurrent = pickerTarget === 'end' ? (endDate || startDate || minStartDate) : (startDate || minStartDate);
  const disabledDaysIndexes = isFaculty ? [0] : [0, 6];

  const visibleGroups = LEAVE_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((t) => !isBlocked(t)) }))
    .filter((g) => g.items.length > 0);

  const guideRows = [...LEAVE_GROUPS.flatMap((g) => g.items), 'Monetization'];

  return (
    <ScrollView style={styles.container}>

      {/* Leave Type Dropdown */}
      <Modal visible={dropdownVisible} transparent animationType="fade" onRequestClose={() => setDropdownVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setDropdownVisible(false)}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Leave Type</Text>
              <TouchableOpacity onPress={() => setDropdownVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Feather name="x" size={20} color="#666" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={visibleGroups}
              keyExtractor={(item) => item.label}
              renderItem={({ item: group }) => (
                <View>
                  <View style={styles.groupHeader}><Text style={styles.groupLabel}>{group.label}</Text></View>
                  {group.items.map((type) => (
                    <TouchableOpacity
                      key={type}
                      style={[styles.dropdownItem, leaveType === type && styles.dropdownItemSelected]}
                      onPress={() => handleSelectLeaveType(type)}
                    >
                      <View style={styles.dropdownItemTextRow}>
                        <Text style={[styles.dropdownItemText, leaveType === type && styles.dropdownItemTextSelected]}>{type}</Text>
                        <Text style={styles.dropdownItemDuration}>{LEAVE_TYPE_DURATION_LABELS[type]}</Text>
                      </View>
                      {leaveType === type && <Feather name="check" size={16} color={PRIMARY} />}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Leave Guide */}
      <Modal visible={guideVisible} transparent animationType="slide" onRequestClose={() => setGuideVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: '88%' }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Leave Guide</Text>
                <Text style={styles.guideSub}>CSC Omnibus Rules on Leave (CS Form No. 6, Revised 2020). Tap a leave to see requirements.</Text>
              </View>
              <TouchableOpacity onPress={() => setGuideVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Feather name="x" size={20} color="#666" />
              </TouchableOpacity>
            </View>
            <FlatList
              data={guideRows}
              keyExtractor={(item) => item}
              renderItem={({ item: label }) => {
                const g = label === 'Monetization' ? null : LEAVE_GUIDE[label];
                const days = g ? g.days : MONETIZATION_GUIDE.days;
                const summary = g ? g.summary : MONETIZATION_GUIDE.summary;
                const filing = g ? g.filing : MONETIZATION_GUIDE.filing;
                const reqs = g ? g.requirements : MONETIZATION_GUIDE.requirements;
                const open = guideExpanded === label;
                const blocked = label !== 'Monetization' && isBlocked(label);
                return (
                  <TouchableOpacity
                    style={[styles.guideRow, blocked && { opacity: 0.5 }]}
                    onPress={() => setGuideExpanded(open ? null : label)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.guideRowHead}>
                      <Text style={styles.guideName}>{label === 'Monetization' ? 'Monetization of Leave Credits' : label}</Text>
                      <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color="#9CA3AF" />
                    </View>
                    <Text style={styles.guideDays}>{days}</Text>
                    {g?.sex ? <Text style={styles.guideTag}>{g.sex === 'female' ? 'Female only' : 'Male only'}</Text> : null}
                    {blocked ? <Text style={[styles.guideTag, { color: '#DC2626' }]}>Not available to you</Text> : null}
                    {open && (
                      <View style={{ marginTop: 8 }}>
                        {g ? <Text style={styles.guideBasis}>{g.basis}</Text> : null}
                        <Text style={styles.guideText}>{summary}</Text>
                        <Text style={styles.guideLabel}>When to file</Text>
                        <Text style={styles.guideText}>{filing}</Text>
                        <Text style={styles.guideLabel}>Requirements</Text>
                        {reqs.map((r) => <Text key={r} style={styles.guideText}>• {r}</Text>)}
                        {g?.requiredUploads ? (
                          <Text style={[styles.guideText, { fontWeight: '600', marginTop: 4 }]}>
                            Must be attached: {g.requiredUploads.join(', ')}
                          </Text>
                        ) : null}
                        {g?.checkedBy ? <Text style={styles.guideBasis}>{g.checkedBy}.</Text> : null}
                      </View>
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Calendar */}
      <Modal visible={pickerTarget !== null} transparent animationType="fade" onRequestClose={closePicker}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={closePicker}>
          <TouchableOpacity activeOpacity={1} style={styles.calendarModalBox} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{pickerTarget === 'end' ? 'Select End Date' : 'Select Start Date'}</Text>
              <TouchableOpacity onPress={closePicker} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Feather name="x" size={20} color="#666" />
              </TouchableOpacity>
            </View>
            {dateRule.note ? <Text style={styles.calendarRuleNote}>{dateRule.note}</Text> : null}
            <Text style={styles.calendarRuleNote}>
              {isFaculty ? 'Sundays are non-working days and cannot be selected.' : 'Saturdays and Sundays are non-working days and cannot be selected.'}
            </Text>
            <Calendar
              current={calendarCurrent || undefined}
              minDate={calendarMinDate}
              maxDate={calendarMaxDate}
              disabledDaysIndexes={disabledDaysIndexes}
              disableAllTouchEventsForDisabledDays
              onDayPress={handleDayPress}
              markedDates={getMarkedDates()}
              theme={{ todayTextColor: PRIMARY, arrowColor: PRIMARY, selectedDayBackgroundColor: PRIMARY, dotColor: PRIMARY, textDayFontWeight: '500', textMonthFontWeight: '700' }}
              style={styles.calendar}
            />
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Double confirmation */}
      <Modal visible={confirmVisible} transparent animationType="fade" onRequestClose={closeConfirm}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: '88%' }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Confirm your leave application</Text>
                <Text style={styles.guideSub}>Please check every detail. Nothing is sent until you press the final button.</Text>
              </View>
              <TouchableOpacity onPress={closeConfirm} disabled={loading} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Feather name="x" size={20} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.confirmScroll} contentContainerStyle={styles.confirmContent}>
              <ReviewRow label="Leave type" value={finalLeaveType} />
              <ReviewRow label="From" value={prettyDate(startDate)} />
              <ReviewRow label="To" value={prettyDate(endDate)} />
              <ReviewRow label="Working days" value={String(numberOfDays)} />
              {hasLocation && (
                <ReviewRow label="Location" value={leaveLocation === 'abroad' ? `Abroad: ${abroadDetails.trim()}` : 'Within Philippines'} />
              )}
              {leaveType === 'Sick Leave' && <ReviewRow label="Details" value={leaveDetails || 'Not specified'} />}
              <ReviewRow label="Reason" value={reason.trim()} />
              {monetizeCredits && (
                <>
                  <ReviewRow label="Monetization" value={`VL ${vlDays} + SL ${slDays} = ${totalMonetizationDays} day(s)`} />
                  <ReviewRow label="Est. amount" value={hasSalaryData ? formatPeso(estimatedAmount) : 'To be computed by HR'} />
                </>
              )}
              <ReviewRow label="Reviewers" value={approvalFlowText} />

              <Text style={[styles.reviewLabel, { marginTop: 12 }]}>Attachments ({attachments.length})</Text>
              {attachments.length > 0 ? (
                <View style={styles.previewGrid}>
                  {attachments.map((file, i) => (
                    <View key={i} style={styles.previewItem}>
                      <Image source={{ uri: file.uri }} style={styles.previewImage} resizeMode="cover" />
                      <Text style={styles.previewName} numberOfLines={1}>{requiredUploads[i] || file.name}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.helperText}>None</Text>
              )}

              <TouchableOpacity
                style={styles.confirmCheckBox}
                onPress={() => setHasConfirmed(!hasConfirmed)}
                disabled={loading}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: hasConfirmed }}
              >
                <View style={[styles.checkbox, hasConfirmed && styles.checkboxChecked]}>
                  {hasConfirmed && <Feather name="check" size={12} color="#fff" />}
                </View>
                <Text style={styles.checkLabel}>I have reviewed the details above and confirm that they are true and correct.</Text>
              </TouchableOpacity>
            </ScrollView>

            <View style={styles.confirmFooter}>
              <TouchableOpacity style={styles.backBtn} onPress={closeConfirm} disabled={loading}>
                <Text style={styles.backBtnText}>Go back and edit</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, (!hasConfirmed || loading) && { opacity: 0.5 }]}
                onPress={submitApplication}
                disabled={!hasConfirmed || loading}
              >
                {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.confirmBtnText}>Yes, submit</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Guide button */}
      <TouchableOpacity style={styles.guideBtn} onPress={() => setGuideVisible(true)}>
        <Feather name="book-open" size={16} color={PRIMARY} />
        <Text style={styles.guideBtnText}>Leave guide: types, days and requirements</Text>
        <Feather name="chevron-right" size={16} color={PRIMARY} />
      </TouchableOpacity>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Leave Information</Text>

        <View style={styles.field}>
          <Text style={styles.label}>Leave Type *</Text>
          <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setDropdownVisible(true)} disabled={loading}>
            <Text style={[styles.dropdownTriggerText, !leaveType && { color: '#aaa' }]}>{leaveType || 'Select a leave type'}</Text>
            <Feather name="chevron-down" size={18} color="#666" />
          </TouchableOpacity>
        </View>

        {/* About this leave */}
        {guide ? (
          <View style={styles.aboutBox}>
            <Text style={styles.aboutTitle}>{leaveType}</Text>
            <Text style={styles.aboutBasis}>{guide.basis}</Text>
            <Text style={styles.aboutText}>{guide.summary}</Text>
            <View style={styles.aboutRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.aboutLabel}>Number of days</Text>
                <Text style={styles.aboutValue}>{guide.days}</Text>
              </View>
            </View>
            <Text style={styles.aboutLabel}>When to file</Text>
            <Text style={styles.aboutValue}>{guide.filing}</Text>
            <Text style={[styles.aboutLabel, { marginTop: 8 }]}>Requirements</Text>
            {guide.requirements.map((r) => (
              <View key={r} style={styles.reqRow}>
                <Feather name="check-circle" size={13} color={PRIMARY} style={{ marginTop: 2 }} />
                <Text style={styles.reqText}>{r}</Text>
              </View>
            ))}
            {guide.checkedBy ? <Text style={styles.aboutBasis}>{guide.checkedBy}.</Text> : null}
          </View>
        ) : null}

        {leaveType === 'Other' && (
          <View style={styles.otherBox}>
            <Text style={styles.label}>Please Specify Leave Type *</Text>
            <RNTextInput style={styles.otherInput} placeholder="Enter the specific type of leave" placeholderTextColor="#aaa" value={otherLeaveType} onChangeText={setOtherLeaveType} />
          </View>
        )}

        {hasLocation && (
          <View style={styles.field}>
            <Text style={styles.label}>Leave Location *</Text>
            <TouchableOpacity style={styles.radioRow} onPress={() => setLeaveLocation('within_ph')} disabled={loading}>
              <View style={[styles.radio, leaveLocation === 'within_ph' && styles.radioSelected]}>
                {leaveLocation === 'within_ph' && <View style={styles.radioDot} />}
              </View>
              <Text style={styles.radioLabel}>Within Philippines</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.radioRow} onPress={() => setLeaveLocation('abroad')} disabled={loading}>
              <View style={[styles.radio, leaveLocation === 'abroad' && styles.radioSelected]}>
                {leaveLocation === 'abroad' && <View style={styles.radioDot} />}
              </View>
              <Text style={styles.radioLabel}>Abroad (Specify)</Text>
            </TouchableOpacity>
            {leaveLocation === 'abroad' && (
              <RNTextInput style={[styles.input, { marginTop: 8 }]} placeholder="Specify country / place" placeholderTextColor="#aaa" value={abroadDetails} onChangeText={setAbroadDetails} editable={!loading} />
            )}
          </View>
        )}

        {leaveType === 'Sick Leave' && (
          <View style={styles.field}>
            <Text style={styles.label}>Details of Sick Leave</Text>
            {(['In Hospital', 'Out Patient'] as const).map((option) => (
              <TouchableOpacity key={option} style={styles.radioRow} onPress={() => setPatientType(patientType === option ? '' : option)} disabled={loading}>
                <View style={[styles.radio, patientType === option && styles.radioSelected]}>
                  {patientType === option && <View style={styles.radioDot} />}
                </View>
                <Text style={styles.radioLabel}>{option}</Text>
              </TouchableOpacity>
            ))}
            <RNTextInput style={[styles.input, { marginTop: 8 }]} placeholder="Specify hospital/clinic and illness" placeholderTextColor="#aaa" value={sickDetails} onChangeText={setSickDetails} editable={!loading} />
          </View>
        )}

        {leaveType ? (
          <View style={styles.field}>
            <Text style={styles.label}>Inclusive Dates *</Text>
            <View style={styles.dateRow}>
              <View style={styles.dateCol}>
                <Text style={styles.dateSubLabel}>Start Date</Text>
                <TouchableOpacity style={styles.dateTrigger} onPress={openStartPicker} disabled={loading}>
                  <Feather name="calendar" size={16} color={PRIMARY} />
                  <Text style={[styles.dateTriggerText, !startDate && { color: '#aaa' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {startDate ? prettyDate(startDate) : 'Pick a date'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.dateCol}>
                <Text style={styles.dateSubLabel}>End Date</Text>
                <TouchableOpacity style={styles.dateTrigger} onPress={openEndPicker} disabled={loading}>
                  <Feather name="calendar" size={16} color={PRIMARY} />
                  <Text style={[styles.dateTriggerText, !endDate && { color: '#aaa' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {endDate ? prettyDate(endDate) : 'Pick a date'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            {dateRule.note ? <Text style={styles.helperText}>{dateRule.note}</Text> : null}
            <Text style={styles.helperText}>
              {isFaculty ? 'Sundays are non-working days and cannot be selected.' : 'Saturdays and Sundays are non-working days and cannot be selected.'}
            </Text>
            {startDate && endDate && dateRule.maxDurationDays ? (
              <Text style={styles.helperText}>{countedDays}/{dateRule.maxDurationDays} {durationUnit} days used</Text>
            ) : null}
            {isWeekendOnlyRange ? <Text style={styles.warningText}>No working days in this range</Text> : null}
          </View>
        ) : null}

        {leaveType ? (
          <View style={styles.field}>
            <Text style={styles.label}>Number of Working Days *</Text>
            <RNTextInput style={[styles.input, { color: daysCount ? PRIMARY : '#aaa' }]} placeholder="Auto-calculated from dates" placeholderTextColor="#aaa" value={daysCount ? `${daysCount} day(s)` : ''} editable={false} />
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>Reason for Leave *</Text>
          <RNTextInput style={[styles.input, styles.textarea]} placeholder="Enter reason for leave" placeholderTextColor="#aaa" value={reason} onChangeText={setReason} multiline numberOfLines={4} textAlignVertical="top" editable={!loading} />
        </View>

        {/* Monetization */}
        <View style={styles.field}>
          {!monetizationOpen ? (
            <View style={styles.closedBox}>
              <Feather name="lock" size={14} color="#6B7280" style={{ marginTop: 2 }} />
              <Text style={styles.closedText}>
                Monetization of leave credits is only available in {monetizationMonthsText} (start and end of the year).
              </Text>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.checkRow}
              onPress={() => {
                const next = !monetizeCredits;
                setMonetizeCredits(next);
                if (!next) {
                  setMonetizationVlDays('');
                  setMonetizationSlDays('');
                }
              }}
              disabled={loading}
            >
              <View style={[styles.checkbox, monetizeCredits && styles.checkboxChecked]}>
                {monetizeCredits && <Feather name="check" size={12} color="#fff" />}
              </View>
              <Text style={styles.checkLabel}>I want to monetize my leave credits</Text>
            </TouchableOpacity>
          )}

          {monetizationOpen && monetizeCredits && (
            <View style={styles.monetizeBox}>
              <Text style={styles.monetizeNotice}>Monetization of leave credits is subject to availability of funds and approval by the agency head.</Text>
              <View style={styles.monetizeRow}>
                <View style={styles.monetizeCol}>
                  <Text style={styles.label} numberOfLines={2}>{'Vacation Leave\n(VL) days'}</Text>
                  <RNTextInput style={styles.input} keyboardType="decimal-pad" placeholder="0" placeholderTextColor="#aaa" value={monetizationVlDays} onChangeText={setMonetizationVlDays} editable={!loading} />
                  <Text style={styles.helperText}>Maximum: {balanceVl !== null ? balanceVl.toFixed(2) : '0.00'} VL days</Text>
                </View>
                <View style={styles.monetizeCol}>
                  <Text style={styles.label} numberOfLines={2}>{'Sick Leave\n(SL) days'}</Text>
                  <RNTextInput style={styles.input} keyboardType="decimal-pad" placeholder="0" placeholderTextColor="#aaa" value={monetizationSlDays} onChangeText={setMonetizationSlDays} editable={!loading} />
                  <Text style={styles.helperText}>Maximum: {balanceSl !== null ? balanceSl.toFixed(2) : '0.00'} SL days</Text>
                </View>
              </View>
              {totalMonetizationDays > 0 && (
                <View style={styles.monetizeSummary}>
                  <View style={styles.monetizeSummaryRow}>
                    <Text style={styles.monetizeSummaryLabel}>Salary / Month:</Text>
                    <Text style={styles.monetizeSummaryValue}>{hasSalaryData ? formatPeso(monthlySalary as number) : '—'}</Text>
                  </View>
                  <View style={styles.monetizeSummaryRow}>
                    <Text style={styles.monetizeSummaryLabel}>Days (VL {vlDays} + SL {slDays}):</Text>
                    <Text style={styles.monetizeSummaryValue}>{totalMonetizationDays}</Text>
                  </View>
                  <View style={styles.monetizeSummaryRow}>
                    <Text style={styles.monetizeSummaryLabel}>Constant Factor (CF):</Text>
                    <Text style={styles.monetizeSummaryValue}>{MONETIZATION_CF}</Text>
                  </View>
                  <View style={[styles.monetizeSummaryRow, styles.monetizeSummaryTotalRow]}>
                    <Text style={styles.monetizeSummaryTotalLabel}>Estimated Amount:</Text>
                    <Text style={styles.monetizeSummaryTotalValue}>{formatPeso(estimatedAmount)}</Text>
                  </View>
                  <Text style={styles.helperText}>*Subject to final computation and fund availability</Text>
                  {!hasSalaryData && <Text style={styles.warningText}>Your monthly salary is not on file yet, so no estimate can be shown.</Text>}
                </View>
              )}
            </View>
          )}
        </View>

        {/* Attachments */}
        <View style={styles.field}>
          <Text style={styles.label}>{requiredUploads.length > 0 ? 'Attachments (Required) *' : 'Attachment (Optional)'}</Text>
          {requiredUploads.length > 0 ? (
            <View style={styles.reqUploadBox}>
              {requiredUploads.map((doc, i) => {
                const done = attachments.length > i;
                return (
                  <View key={doc} style={styles.reqRow}>
                    <Feather name={done ? 'check-circle' : 'circle'} size={14} color={done ? '#059669' : '#9CA3AF'} style={{ marginTop: 1 }} />
                    <Text style={[styles.reqText, done && { color: '#059669' }]}>{doc}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}
          <Text style={styles.helperText}>Take a photo of each document · {attachments.length}/5 files</Text>
          <TouchableOpacity
            style={[styles.uploadBox, compressing && { opacity: 0.6 }]}
            onPress={handlePickFiles}
            disabled={loading || compressing || attachments.length >= 5}
          >
            {compressing ? (
              <>
                <ActivityIndicator color={PRIMARY} size="small" />
                <Text style={[styles.helperText, { marginTop: 6 }]}>Compressing photo(s)…</Text>
              </>
            ) : (
              <>
                <Text style={{ fontWeight: '600', color: '#444' }}>Tap to add photos</Text>
                <Text style={styles.helperText}>Select from your album</Text>
              </>
            )}
          </TouchableOpacity>
          {attachments.length > 0 && (
            <View style={styles.previewGrid}>
              {attachments.map((file, i) => (
                <View key={i} style={styles.previewItem}>
                  <Image source={{ uri: file.uri }} style={styles.previewImage} resizeMode="cover" />
                  <TouchableOpacity style={styles.removeBtn} onPress={() => setAttachments(attachments.filter((_, idx) => idx !== i))}>
                    <Feather name="x" size={10} color="#fff" />
                  </TouchableOpacity>
                  <Text style={styles.previewName} numberOfLines={1}>{requiredUploads[i] || file.name}</Text>
                  {file.size > 0 && <Text style={styles.previewSize}>{(file.size / 1024 / 1024).toFixed(2)} MB</Text>}
                </View>
              ))}
            </View>
          )}
        </View>

        <TouchableOpacity style={[styles.submitBtn, (loading || compressing) && { opacity: 0.7 }]} onPress={handleSubmit} disabled={loading || compressing}>
          <Text style={styles.submitText}>Review and Submit</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoText}>• Approval flow: {approvalFlowText}</Text>
        <Text style={styles.infoText}>• Check your leave balance before applying</Text>
        <Text style={styles.infoText}>• Days are automatically calculated from date range</Text>
        <Text style={styles.infoText}>• You will receive notifications on approval status</Text>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F5F5' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', paddingHorizontal: 16 },
  modalBox: { backgroundColor: '#fff', borderRadius: 16, maxHeight: '80%', overflow: 'hidden' },
  calendarModalBox: { backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', paddingBottom: 16 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: BORDER, gap: 8 },
  modalTitle: { fontSize: 16, fontWeight: 'bold', color: '#1a1a1a' },
  groupHeader: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#F9FAFB', borderTopWidth: 1, borderTopColor: BORDER },
  groupLabel: { fontSize: 11, fontWeight: '700', color: '#6B7280', letterSpacing: 0.5 },
  dropdownItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F5F5F5' },
  dropdownItemSelected: { backgroundColor: `${PRIMARY}08` },
  dropdownItemTextRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flex: 1, gap: 8 },
  dropdownItemText: { fontSize: 15, color: '#374151' },
  dropdownItemTextSelected: { color: PRIMARY, fontWeight: '600' },
  dropdownItemDuration: { fontSize: 11, color: '#9CA3AF', flexShrink: 0 },

  guideSub: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  guideRow: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  guideRowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  guideName: { fontSize: 14, fontWeight: '600', color: '#1a1a1a', flex: 1 },
  guideDays: { fontSize: 12, color: PRIMARY, marginTop: 2, fontWeight: '600' },
  guideTag: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  guideBasis: { fontSize: 11, color: '#9CA3AF', marginBottom: 4, marginTop: 2 },
  guideLabel: { fontSize: 11, fontWeight: '700', color: '#6B7280', marginTop: 8, marginBottom: 2 },
  guideText: { fontSize: 13, color: '#374151', lineHeight: 19 },
  guideBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', marginHorizontal: 16, marginTop: 16, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: `${PRIMARY}40` },
  guideBtnText: { flex: 1, color: PRIMARY, fontWeight: '600', fontSize: 14 },

  aboutBox: { backgroundColor: `${PRIMARY}0D`, borderLeftWidth: 4, borderLeftColor: PRIMARY, borderRadius: 10, padding: 14, marginBottom: 18 },
  aboutTitle: { fontSize: 15, fontWeight: '700', color: '#1a1a1a' },
  aboutBasis: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  aboutText: { fontSize: 13, color: '#374151', marginTop: 8, lineHeight: 19 },
  aboutRow: { flexDirection: 'row', marginTop: 8 },
  aboutLabel: { fontSize: 11, color: '#6B7280', marginTop: 6 },
  aboutValue: { fontSize: 13, color: '#1a1a1a', fontWeight: '600' },
  reqRow: { flexDirection: 'row', gap: 6, marginTop: 4, alignItems: 'flex-start' },
  reqText: { flex: 1, fontSize: 13, color: '#374151', lineHeight: 18 },
  reqUploadBox: { backgroundColor: '#F9FAFB', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: BORDER },
  closedBox: { flexDirection: 'row', gap: 8, backgroundColor: '#F3F4F6', borderRadius: 10, padding: 12 },
  closedText: { flex: 1, fontSize: 13, color: '#6B7280', lineHeight: 18 },

  card: { backgroundColor: '#fff', borderRadius: 14, margin: 16, padding: 20, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: '#1a1a1a', marginBottom: 20 },
  field: { marginBottom: 18 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 },
  helperText: { fontSize: 11, color: '#9CA3AF', marginTop: 4 },
  warningText: { fontSize: 11, color: '#DC2626', marginTop: 4, fontWeight: '600' },
  dropdownTrigger: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1.5, borderColor: PRIMARY, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 14, backgroundColor: '#FEF2F2' },
  dropdownTriggerText: { fontSize: 15, color: '#1a1a1a', fontWeight: '500' },
  otherBox: { backgroundColor: '#EFF6FF', borderRadius: 10, padding: 14, marginBottom: 18, borderWidth: 1, borderColor: '#BFDBFE' },
  otherInput: { backgroundColor: '#fff', borderWidth: 1, borderColor: BORDER, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#1a1a1a', marginTop: 4 },
  input: { borderWidth: 1.5, borderColor: BORDER, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: '#1a1a1a', backgroundColor: '#fff' },
  textarea: { height: 100, textAlignVertical: 'top' },
  dateRow: { flexDirection: 'row', gap: 12 },
  dateCol: { flex: 1 },
  dateSubLabel: { fontSize: 12, fontWeight: '600', color: '#6B7280', marginBottom: 6 },
  dateTrigger: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderColor: BORDER, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 14, backgroundColor: '#fff' },
  dateTriggerText: { flex: 1, fontSize: 13, color: '#1a1a1a', fontWeight: '500' },
  calendar: { borderRadius: 12, marginHorizontal: 12 },
  calendarRuleNote: { fontSize: 11, color: '#9CA3AF', marginTop: 10, marginHorizontal: 16, textAlign: 'center' },
  radioRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#F5F5F5' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#D1D5DB', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  radioSelected: { borderColor: PRIMARY },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: PRIMARY },
  radioLabel: { fontSize: 15, color: '#374151' },
  checkRow: { flexDirection: 'row', alignItems: 'center' },
  checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, borderColor: '#D1D5DB', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  checkboxChecked: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  checkLabel: { fontSize: 14, color: '#374151', flex: 1 },
  monetizeBox: { backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 14, marginTop: 12 },
  monetizeNotice: { fontSize: 12, color: '#92400E', marginBottom: 12 },
  monetizeRow: { flexDirection: 'row', gap: 12 },
  monetizeCol: { flex: 1 },
  monetizeSummary: { backgroundColor: '#FDF1E7', borderRadius: 10, padding: 14, marginTop: 14 },
  monetizeSummaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  monetizeSummaryLabel: { fontSize: 13, color: '#6B7280', flexShrink: 1, paddingRight: 8 },
  monetizeSummaryValue: { fontSize: 13, color: '#1a1a1a', fontWeight: '600' },
  monetizeSummaryTotalRow: { borderTopWidth: 1, borderTopColor: '#E5D5C5', paddingTop: 8, marginTop: 4, marginBottom: 4 },
  monetizeSummaryTotalLabel: { fontSize: 14, fontWeight: '700', color: '#1a1a1a' },
  monetizeSummaryTotalValue: { fontSize: 16, fontWeight: '700', color: PRIMARY },
  uploadBox: { borderWidth: 2, borderColor: BORDER, borderStyle: 'dashed', borderRadius: 12, paddingVertical: 24, alignItems: 'center', marginTop: 8, backgroundColor: '#FAFAFA' },
  previewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  previewItem: { width: '30%', position: 'relative' },
  previewImage: { width: '100%', height: 90, borderRadius: 8 },
  removeBtn: { position: 'absolute', top: -6, right: -6, backgroundColor: '#EF4444', borderRadius: 10, width: 20, height: 20, justifyContent: 'center', alignItems: 'center' },
  previewName: { fontSize: 10, color: '#666', marginTop: 4, textAlign: 'center' },
  previewSize: { fontSize: 9, color: '#9CA3AF', textAlign: 'center' },
  submitBtn: { backgroundColor: PRIMARY, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  submitText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  infoCard: { backgroundColor: '#F9FAFB', borderRadius: 14, margin: 16, marginTop: 0, padding: 16, borderWidth: 1, borderColor: BORDER },
  infoText: { fontSize: 12, color: '#6B7280', marginBottom: 5 },

  confirmScroll: { flexShrink: 1 },
  confirmContent: { padding: 16 },
  reviewRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 },
  reviewLabel: { fontSize: 13, color: '#6B7280' },
  reviewValue: { flex: 1, fontSize: 13, color: '#1a1a1a', fontWeight: '600', textAlign: 'right' },
  confirmCheckBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F4F6', borderRadius: 10, padding: 12, marginTop: 14 },
  confirmFooter: { flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: 1, borderTopColor: BORDER },
  backBtn: { flex: 1, borderWidth: 1.5, borderColor: BORDER, borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  backBtnText: { color: '#374151', fontWeight: '600', fontSize: 14 },
  confirmBtn: { flex: 1, backgroundColor: PRIMARY, borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  confirmBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});