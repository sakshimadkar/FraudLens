import {
    AlertTriangle,
    ShieldCheck,
    ShieldAlert,
    Trash2,
    Calendar,
    Activity,
    ChevronDown,
    ChevronUp,
    Download,
    CheckCircle2,
    Info,
    Tag,
    AlertCircle,
    Shield
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useState, useRef } from 'react';
import jsPDF from 'jspdf';
import toast from 'react-hot-toast';

const DEFAULT_DISCLAIMER = 'FraudLens provides informational risk indicators and is not legal, financial, or law-enforcement advice.';

const ScanCard = ({ scan, onDelete }) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const cardRef = useRef(null);

    // Backward-compatible field normalization
    const riskLevel = scan.riskLevel || (
        scan.result === 'Safe' ? 'LOW' : scan.result === 'Dangerous' ? 'HIGH' : 'MEDIUM'
    );
    const category = scan.category || 'UNKNOWN';
    const summary = scan.summary || scan.analysis || (scan.reasons && scan.reasons[0]) || 'Analysis completed.';
    const rawSignals = (scan.signals && scan.signals.length > 0)
        ? scan.signals
        : (scan.reasons || []).map((r) => ({
            type: 'OTHER',
            severity: riskLevel,
            evidence: '',
            explanation: r,
            source: 'AI_ANALYSIS'
        }));
    const recommendedActions = (scan.recommendedActions && scan.recommendedActions.length > 0)
        ? scan.recommendedActions
        : (scan.recommendation ? [scan.recommendation] : []);
    const needsManualVerification = scan.needsManualVerification !== undefined
        ? scan.needsManualVerification
        : (riskLevel !== 'LOW');
    const disclaimer = scan.disclaimer || DEFAULT_DISCLAIMER;
    const fallbackUsed = Boolean(scan.fallbackUsed);
    const riskScore = scan.riskScore ?? (riskLevel === 'LOW' ? 10 : riskLevel === 'HIGH' ? 85 : 50);

    const getStatusStyles = (level) => {
        switch (level) {
            case 'LOW':
                return {
                    color: 'text-emerald-600 dark:text-success',
                    bg: 'bg-success/10',
                    border: 'border-success/30',
                    glow: 'shadow-[0_0_20px_rgba(0,255,136,0.3)]',
                    icon: ShieldCheck,
                    badgeText: 'LOW RISK'
                };
            case 'MEDIUM':
                return {
                    color: 'text-warning',
                    bg: 'bg-warning/10',
                    border: 'border-warning/30',
                    glow: 'shadow-[0_0_20px_rgba(255,157,0,0.3)]',
                    icon: AlertTriangle,
                    badgeText: 'MEDIUM RISK'
                };
            case 'HIGH':
                return {
                    color: 'text-danger',
                    bg: 'bg-danger/10',
                    border: 'border-danger/30',
                    glow: 'shadow-[0_0_20px_rgba(255,0,60,0.3)]',
                    icon: ShieldAlert,
                    badgeText: 'HIGH RISK'
                };
            default:
                return {
                    color: 'text-gray-400',
                    bg: 'bg-inner-light',
                    border: 'border-border',
                    glow: '',
                    icon: Activity,
                    badgeText: 'ANALYZED'
                };
        }
    };

    const getSeverityBadgeStyles = (sev) => {
        switch (sev) {
            case 'HIGH':
                return 'bg-danger/15 text-danger border-danger/30 font-semibold';
            case 'MEDIUM':
                return 'bg-warning/15 text-warning border-warning/30 font-semibold';
            case 'LOW':
                return 'bg-success/15 text-success border-success/30 font-semibold';
            default:
                return 'bg-inner text-gray-500 border-border font-semibold';
        }
    };

    const styles = getStatusStyles(riskLevel);
    const StatusIcon = styles.icon;

    const exportPDF = () => {
        if (isExporting) return;
        setIsExporting(true);

        try {
            const pdf = new jsPDF({
                orientation: 'portrait',
                unit: 'px',
                format: 'a4'
            });

            const pageWidth = pdf.internal.pageSize.getWidth();
            const margin = 30;
            let yPos = margin;

            // Background
            pdf.setFillColor(15, 15, 15);
            pdf.rect(0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight(), 'F');

            // Header
            pdf.setTextColor(255, 255, 255);
            pdf.setFontSize(22);
            pdf.setFont('helvetica', 'bold');
            pdf.text('FraudLens Structured Risk Report', margin, yPos);
            yPos += 20;

            pdf.setTextColor(150, 150, 150);
            pdf.setFontSize(10);
            pdf.setFont('helvetica', 'normal');
            pdf.text(`Generated: ${new Date(scan.timestamp || Date.now()).toLocaleString()}`, margin, yPos);
            yPos += 25;

            // Badges
            let resultColor = [255, 255, 255];
            if (riskLevel === 'LOW') resultColor = [0, 255, 136];
            else if (riskLevel === 'MEDIUM') resultColor = [255, 157, 0];
            else if (riskLevel === 'HIGH') resultColor = [255, 0, 60];

            pdf.setTextColor(resultColor[0], resultColor[1], resultColor[2]);
            pdf.setFontSize(15);
            pdf.setFont('helvetica', 'bold');
            pdf.text(`Risk Level: ${riskLevel} (${styles.badgeText})`, margin, yPos);

            pdf.setTextColor(255, 255, 255);
            pdf.text(`Score: ${riskScore}% | Category: ${category.replace(/_/g, ' ')}`, margin + 200, yPos);
            yPos += 25;

            // Summary
            pdf.setTextColor(0, 242, 255);
            pdf.setFontSize(13);
            pdf.setFont('helvetica', 'bold');
            pdf.text('Summary:', margin, yPos);
            yPos += 14;

            pdf.setTextColor(220, 220, 220);
            pdf.setFontSize(11);
            pdf.setFont('helvetica', 'normal');
            const summaryLines = pdf.splitTextToSize(summary, pageWidth - margin * 2);
            pdf.text(summaryLines, margin, yPos);
            yPos += (summaryLines.length * 14) + 16;

            // Signals
            if (rawSignals.length > 0) {
                pdf.setTextColor(255, 157, 0);
                pdf.setFontSize(13);
                pdf.setFont('helvetica', 'bold');
                pdf.text('Risk Signals & Indicators:', margin, yPos);
                yPos += 14;

                pdf.setFontSize(10);
                pdf.setFont('helvetica', 'normal');
                rawSignals.forEach((sig) => {
                    const lineText = `• [${sig.severity}] ${sig.type.replace(/_/g, ' ')}: ${sig.explanation}${sig.evidence ? ` (Snippet: "${sig.evidence}")` : ''}`;
                    const splitLines = pdf.splitTextToSize(lineText, pageWidth - margin * 2);
                    pdf.setTextColor(200, 200, 200);
                    pdf.text(splitLines, margin, yPos);
                    yPos += splitLines.length * 13;
                });
                yPos += 12;
            }

            // Recommended Actions
            if (recommendedActions.length > 0) {
                pdf.setTextColor(0, 255, 136);
                pdf.setFontSize(13);
                pdf.setFont('helvetica', 'bold');
                pdf.text('Recommended Actions:', margin, yPos);
                yPos += 14;

                pdf.setTextColor(220, 220, 220);
                pdf.setFontSize(10);
                pdf.setFont('helvetica', 'normal');
                recommendedActions.forEach((act) => {
                    const actLines = pdf.splitTextToSize(`✓ ${act}`, pageWidth - margin * 2);
                    pdf.text(actLines, margin, yPos);
                    yPos += actLines.length * 13;
                });
                yPos += 16;
            }

            // Disclaimer
            pdf.setTextColor(120, 120, 120);
            pdf.setFontSize(8);
            pdf.setFont('helvetica', 'italic');
            const discLines = pdf.splitTextToSize(`Disclaimer: ${disclaimer}`, pageWidth - margin * 2);
            pdf.text(discLines, margin, yPos);

            pdf.save(`FraudLens_${riskLevel}_Risk_Report.pdf`);
            toast.success('Report downloaded!');
        } catch (error) {
            console.error('Failed to generate PDF', error);
            toast.error('Failed to export PDF');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <motion.div
            ref={cardRef}
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className={`glass p-6 rounded-3xl relative overflow-hidden group transition-all duration-300 border ${styles.border} hover:shadow-[0_10px_40px_rgba(0,0,0,0.2)] bg-card flex flex-col`}
        >
            {/* Background ambient glow */}
            <div className={`absolute top-0 right-0 w-64 h-64 -mr-32 -mt-32 rounded-full blur-[100px] opacity-30 transition-opacity duration-700 group-hover:opacity-60 ${styles.bg}`} />

            {/* Header: Risk badge, Category, Fallback, Actions */}
            <div className="flex justify-between items-start mb-6 relative z-10 gap-3 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                    <div className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-widest flex items-center gap-2 border ${styles.border} ${styles.bg} ${styles.color} ${styles.glow}`}>
                        <StatusIcon className="w-4 h-4 animate-pulse" />
                        {styles.badgeText}
                    </div>

                    <div className="px-3 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 bg-inner-light border border-border text-gray-700 dark:text-gray-300">
                        <Tag className="w-3 h-3 text-[var(--primary)]" />
                        {category.replace(/_/g, ' ')}
                    </div>

                    {fallbackUsed && (
                        <div className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-warning/15 border border-warning/30 text-warning flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            Fallback Mode
                        </div>
                    )}
                </div>

                <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <button
                        onClick={exportPDF}
                        disabled={isExporting}
                        title="Export Structured Report to PDF"
                        className="p-2.5 bg-primary/10 hover:bg-primary text-[var(--primary)] hover:text-white border border-primary/20 hover:border-primary rounded-xl transition-all duration-300 shadow-[0_0_10px_var(--primary-glow)] hover:shadow-[0_0_15px_var(--primary-glow)] disabled:opacity-50"
                    >
                        <Download className="w-4 h-4" />
                    </button>
                    {onDelete && (
                        <button
                            onClick={() => onDelete(scan._id)}
                            title="Delete Scan"
                            className="p-2.5 bg-danger/10 hover:bg-danger text-danger hover:text-white border border-danger/20 hover:border-danger rounded-xl transition-all duration-300 shadow-[0_0_10px_rgba(255,0,60,0.1)] hover:shadow-[0_0_15px_rgba(255,0,60,0.5)]"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>

            {/* Analyzed Content Preview */}
            <div className="mb-6 relative z-10">
                <p className="text-gray-500 text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5" />
                    {scan.type === 'url' ? 'Analyzed URL' : 'Analyzed Message'}
                </p>
                <div className="p-4 bg-inner border border-border rounded-xl shadow-inner">
                    <p className="text-gray-200 font-mono text-sm break-all leading-relaxed">{scan.content}</p>
                </div>
            </div>

            {/* Structured Summary Card */}
            <div className="p-5 bg-inner rounded-xl border border-border mb-6 space-y-4 relative z-10 shadow-lg">
                <div>
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-2">
                        <Info className="w-4 h-4 text-[var(--primary)]" /> Risk Summary
                    </h4>
                    <p className="text-sm text-gray-200 leading-relaxed font-medium">
                        {summary}
                    </p>
                </div>

                {/* Recommended Actions */}
                {recommendedActions.length > 0 && (
                    <div className="pt-2 border-t border-border">
                        <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2.5 flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-success" /> Recommended Protective Actions
                        </h4>
                        <ul className="space-y-2">
                            {recommendedActions.map((action, i) => (
                                <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                                    <CheckCircle2 className="w-4 h-4 text-success mt-0.5 shrink-0" />
                                    <span className="leading-relaxed">{action}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>

            {/* "Why Flagged" / Detailed Signals Accordion */}
            <div className="relative z-10 mb-6">
                <button
                    onClick={() => setIsExpanded(!isExpanded)}
                    className="w-full flex items-center justify-between p-4 bg-inner-light hover:bg-inner border border-border rounded-xl transition-all font-bold text-sm text-[var(--primary)] shadow-sm"
                >
                    <span className="flex items-center gap-2">
                        <Shield className="w-4 h-4" />
                        Why Was This Flagged? ({rawSignals.length} Indicator{rawSignals.length === 1 ? '' : 's'})
                    </span>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                <AnimatePresence>
                    {isExpanded && (
                        <motion.div
                            initial={{ opacity: 0, height: 0, marginTop: 0 }}
                            animate={{ opacity: 1, height: 'auto', marginTop: 12 }}
                            exit={{ opacity: 0, height: 0, marginTop: 0 }}
                            className="overflow-hidden"
                        >
                            <div className="p-5 bg-inner border border-border rounded-xl space-y-5 shadow-inner">
                                {/* Score and Confidence Meter */}
                                <div className="grid grid-cols-2 gap-6 pb-4 border-b border-border">
                                    <div className="space-y-2">
                                        <div className="flex justify-between text-xs font-bold uppercase tracking-widest">
                                            <span className="text-gray-400">Threat Score</span>
                                            <span className={styles.color}>{riskScore}%</span>
                                        </div>
                                        <div className="h-2 bg-inner-light rounded-full overflow-hidden border border-border">
                                            <motion.div
                                                initial={{ width: 0 }}
                                                animate={{ width: `${riskScore}%` }}
                                                transition={{ duration: 0.8 }}
                                                className={`h-full ${styles.bg.split('/')[0]} shadow-[0_0_10px_currentColor] ${styles.color}`}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <div className="flex justify-between text-xs font-bold uppercase tracking-widest">
                                            <span className="text-gray-400">Verification</span>
                                            <span className={needsManualVerification ? 'text-amber-600 dark:text-warning' : 'text-emerald-600 dark:text-success'}>
                                                {needsManualVerification ? 'Manual Review' : 'Verified'}
                                            </span>
                                        </div>
                                        <div className="h-2 bg-inner-light rounded-full overflow-hidden border border-border">
                                            <motion.div
                                                initial={{ width: 0 }}
                                                animate={{ width: needsManualVerification ? '70%' : '100%' }}
                                                transition={{ duration: 0.8 }}
                                                className={`h-full ${needsManualVerification ? 'bg-warning shadow-[0_0_10px_rgba(255,157,0,0.5)]' : 'bg-success shadow-[0_0_10px_rgba(0,255,136,0.5)]'}`}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Signal Cards */}
                                <div className="space-y-3">
                                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">
                                        Detected Signals & Evidence
                                    </h4>
                                    {rawSignals.map((sig, i) => (
                                        <div
                                            key={i}
                                            className="p-3.5 bg-inner-light rounded-xl border border-border space-y-2.5"
                                        >
                                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                                <span className="text-xs font-bold tracking-wider text-gray-200 uppercase">
                                                    {sig.type?.replace(/_/g, ' ') || 'INDICATOR'}
                                                </span>
                                                <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded border ${getSeverityBadgeStyles(sig.severity)}`}>
                                                    {sig.severity || 'MEDIUM'} SEVERITY
                                                </span>
                                            </div>

                                            <p className="text-xs text-gray-300 leading-relaxed">
                                                {sig.explanation}
                                            </p>

                                            {sig.evidence && (
                                                <div className="text-[11px] font-mono bg-inner border border-border px-3 py-1.5 rounded-lg break-words shadow-xs">
                                                    <span className="font-semibold text-gray-500 font-sans mr-1">Evidence:</span>
                                                    <span className="font-semibold text-evidence">"{sig.evidence}"</span>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Disclaimer */}
            <p className="text-[11px] text-gray-500 italic mb-4 leading-relaxed relative z-10">
                {disclaimer}
            </p>

            {/* Footer with date and risk score */}
            <div className="flex items-center justify-between mt-auto pt-4 border-t border-border relative z-10">
                <div className="flex items-center gap-2 text-xs text-gray-500 font-bold uppercase tracking-widest">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(scan.timestamp || Date.now()).toLocaleDateString()}
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-500 uppercase font-bold tracking-widest">Threat Score</span>
                    <span className={`text-xl font-black tracking-tighter drop-shadow-[0_0_8px_currentColor] ${styles.color}`}>
                        {riskScore}%
                    </span>
                </div>
            </div>
        </motion.div>
    );
};

export default ScanCard;
