import { StyleSheet } from 'react-native';

export const customerFormColors = (dark: boolean) => ({
  background: dark ? '#0f172a' : '#ffffff',
  text: dark ? '#f1f5f9' : '#0f172a',
  muted: dark ? '#cbd5e1' : '#475569',
  border: dark ? '#475569' : '#cbd5e1',
  blue: dark ? '#93c5fd' : '#1d4ed8',
  selected: dark ? '#1e3a5f' : '#eff6ff',
  error: dark ? '#fca5a5' : '#b91c1c',
});

export type CustomerFormColors = ReturnType<typeof customerFormColors>;

export const customerFormStyles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    minHeight: 60,
    paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 20, fontWeight: '700' },
  scroll: { padding: 16, gap: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  field: { flexGrow: 1, gap: 4 },
  column: { flex: 1, minWidth: 0 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { minHeight: 42, paddingHorizontal: 5, paddingVertical: 7, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  list: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
  contact: { gap: 8, padding: 10 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  contactBody: { flex: 1, minWidth: 0, gap: 8 },
  contactSeparator: { borderTopWidth: StyleSheet.hairlineWidth },
  contactLabel: { fontSize: 12, fontWeight: '600' },
  primaryContact: { borderLeftWidth: 3, paddingVertical: 14 },
  primaryContactLabel: { fontSize: 15, fontWeight: '700' },
  primaryLabel: { fontSize: 14, fontWeight: '700' },
  primaryInput: { minHeight: 48, fontSize: 18, fontWeight: '700' },
  dragHandle: { alignItems: 'center', justifyContent: 'center', minHeight: 44, width: 30 },
  action: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44, paddingHorizontal: 6 },
  choice: { alignSelf: 'flex-start', paddingHorizontal: 9, minHeight: 40, borderRadius: 8, borderWidth: 1, justifyContent: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  error: { fontSize: 12 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16, gap: 8 },
  submit: { alignItems: 'center', justifyContent: 'center', minHeight: 46, borderRadius: 10, backgroundColor: '#1d4ed8' },
  submitText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.5 },
});
