import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    flexDirection: 'column',
  },
  sheetDark: {
    backgroundColor: '#0f172a',
    borderColor: '#1e293b',
  },
  sheetFullscreen: {
    width: '100%',
    height: '100%',
    borderRadius: 0,
    borderWidth: 0,
  },
  sheetCentered: {
    borderRadius: 24,
    borderWidth: 1,
    shadowColor: '#020617',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  headerDark: {
    borderBottomColor: '#1e293b',
  },
  headerIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  successBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successBadgeDark: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 2,
  },
  textDark: {
    color: '#f8fafc',
  },
  mutedDark: {
    color: '#94a3b8',
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonDark: {
    backgroundColor: '#1e293b',
  },
  scrollView: {
    flex: 1,
    minHeight: 0,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  loadingBox: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  summaryBanner: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    padding: 12,
    gap: 8,
  },
  summaryBannerDark: {
    borderColor: '#334155',
    backgroundColor: 'rgba(30, 41, 59, 0.5)',
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pillBlue: {
    backgroundColor: '#dbeafe',
  },
  pillBlueText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1e40af',
  },
  pillGreen: {
    backgroundColor: '#dcfce7',
  },
  pillGreenText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
  },
  pillGray: {
    backgroundColor: '#e2e8f0',
  },
  pillGrayText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
  },
  pillAmber: {
    backgroundColor: '#f59e0b',
  },
  pillAmberText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#3b1900',
  },
  grid: {
    gap: 12,
  },
  gridTwoColumn: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
  },
  gridItemHalf: {
    width: '48.8%',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    padding: 14,
    gap: 10,
  },
  cardDark: {
    borderColor: '#334155',
    backgroundColor: '#1e293b',
  },
  cardHeader: {
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 8,
    gap: 2,
  },
  cardHeaderDark: {
    borderBottomColor: '#334155',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  cardMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  channelBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    padding: 10,
    gap: 8,
  },
  channelBoxDark: {
    borderColor: '#334155',
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
  },
  channelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  channelTitle: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    color: '#1e293b',
  },
  checklistItem: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  warningBox: {
    borderRadius: 10,
    backgroundColor: '#f59e0b',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 3,
  },
  warningText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3b1900',
  },
  actionButton: {
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  actionButtonDisabled: {
    opacity: 0.5,
  },
  btnBlue: {
    backgroundColor: '#2563eb',
  },
  btnRedOutline: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#fecdd3',
  },
  btnGreen: {
    backgroundColor: '#059669',
  },
  btnAmberOutline: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  btnMuted: {
    backgroundColor: '#e2e8f0',
  },
  btnWhiteText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    color: '#ffffff',
  },
  btnDangerText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    color: '#be123c',
  },
  btnAmberText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    color: '#92400e',
  },
  btnMutedText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    color: '#475569',
  },
  errorBanner: {
    borderRadius: 12,
    backgroundColor: '#ffe4e6',
    borderWidth: 1,
    borderColor: '#fecdd3',
    padding: 10,
    gap: 6,
  },
  errorBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9f1239',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  footerDark: {
    borderTopColor: '#1e293b',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1d4ed8',
  },
  finishButton: {
    borderRadius: 12,
    backgroundColor: '#0f172a',
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishButtonDark: {
    backgroundColor: '#f8fafc',
  },
  finishButtonText: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: '#ffffff',
  },
  finishButtonTextDark: {
    color: '#0f172a',
  },
});
