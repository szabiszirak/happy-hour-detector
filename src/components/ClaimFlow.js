import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t as tr } from "../i18n";
import { useMemo, useRef, useState } from "react";
import { useApp } from "../context";
import { validateCompanyReg, validatePhone, validateTaxNumber } from "../domain/businessId";
import { buildClaim, canSubmitClaim, CLAIM_ROLE_LABELS, DOC_KIND_LABELS, DOC_RETENTION_DAYS, documentsError, EMPTY_DRAFT, UPLOAD_LIMITS, validateClaimDraft, validateUpload, } from "../domain/ownership";
const STEP_TITLES = ["Vállalkozás adatai", "Igazolások", "Ellenőrzés és beküldés"];
const UPLOAD_KINDS = ["storefront", "receipt", "registry"];
/** „Ez az én helyem” – kocsmáros hely-igénylés 3 lépésben. */
export function ClaimFlow({ place, myClaims, onClose }) {
    const { repo, user, owners, toast, caps } = useApp();
    const claimId = useMemo(() => repo.newId("claims"), [repo]);
    const [step, setStep] = useState(0);
    const [d, setD] = useState({ ...EMPTY_DRAFT, contactName: user.displayName });
    const [touched, setTouched] = useState({});
    const [uploading, setUploading] = useState(null);
    const [uploadErr, setUploadErr] = useState(null);
    const [busy, setBusy] = useState(false);
    const fileRef = useRef(null);
    const kindRef = useRef("storefront");
    const can = canSubmitClaim(user.uid, place.id, myClaims, owners);
    const errors = validateClaimDraft(d);
    const set = (patch) => setD({ ...d, ...patch });
    const blur = (k) => setTouched({ ...touched, [k]: true });
    const err = (k) => (touched[k] ? errors[k] : undefined);
    const step1Ok = !errors.role && !errors.businessName && !errors.taxNumber && !errors.companyReg && !errors.contactName && !errors.phone;
    const step2Ok = !documentsError(d.documents);
    const pickFile = (kind) => {
        kindRef.current = kind;
        setUploadErr(null);
        fileRef.current?.click();
    };
    const onFiles = async (files) => {
        if (!files?.length)
            return;
        const kind = kindRef.current;
        let docs = d.documents;
        setUploading(kind);
        try {
            for (const f of Array.from(files)) {
                const e = validateUpload({ name: f.name, mime: f.type, size: f.size }, docs.length);
                if (e) {
                    setUploadErr(`${f.name}: ${e}`);
                    continue;
                }
                docs = [...docs, await repo.uploadClaimDocument(user.uid, claimId, f, kind)];
            }
            setD((cur) => ({ ...cur, documents: docs }));
        }
        catch (e) {
            setUploadErr(e instanceof Error ? e.message : tr("A feltöltés nem sikerült."));
        }
        finally {
            setUploading(null);
            if (fileRef.current)
                fileRef.current.value = "";
        }
    };
    const submit = async () => {
        setTouched({ role: true, businessName: true, taxNumber: true, companyReg: true, contactName: true, phone: true, documents: true, consent: true });
        if (Object.keys(errors).length)
            return;
        setBusy(true);
        try {
            await repo.submitClaim(buildClaim(d, user, place, claimId, Date.now()));
            toast(tr("Igénylés beküldve – az ellenőrzés állapotát a Kocsmáros felületen látod."));
            onClose();
        }
        catch (e) {
            toast(e instanceof Error ? e.message : tr("A beküldés nem sikerült."));
            setBusy(false);
        }
    };
    const tax = d.taxNumber ? validateTaxNumber(d.taxNumber) : null;
    return (_jsx("div", { className: "sheet-backdrop", onClick: onClose, children: _jsxs("div", { className: "sheet claim", onClick: (e) => e.stopPropagation(), role: "dialog", "aria-label": tr("Ez az én helyem"), children: [_jsxs("div", { className: "sheet-head", children: [_jsxs("div", { children: [_jsxs("span", { className: "muted small", children: [tr("Kocsmáros profil ·"), " ", place.name] }), _jsx("h2", { children: tr("Ez az én helyem") })] }), _jsx("button", { className: "icon-btn", onClick: onClose, "aria-label": tr("Bezárás"), children: "\u2715" })] }), !caps.canClaim ? (_jsx("p", { className: "check-note", children: tr("Helyet igényelni kocsmáros fiókkal lehet – válts kocsmáros fiókra a menüben.") })) : !can.ok ? (_jsx("p", { className: "check-note", children: tr(can.reason) })) : (_jsxs(_Fragment, { children: [_jsx("ol", { className: "claim-steps", children: STEP_TITLES.map((title, i) => (_jsxs("li", { className: i === step ? "on" : i < step ? "done" : "", children: [_jsx("span", { children: i + 1 }), tr(title)] }, title))) }), step === 0 && (_jsxs("div", { className: "claim-body", children: [_jsxs("div", { className: "field", children: [_jsx("span", { children: tr("Milyen minőségben igényled?") }), _jsx("div", { className: "chips", role: "radiogroup", children: Object.keys(CLAIM_ROLE_LABELS).map((r) => (_jsx("button", { role: "radio", "aria-checked": d.role === r, className: `chip ${d.role === r ? "on" : ""}`, onClick: () => set({ role: r }), children: tr(CLAIM_ROLE_LABELS[r]) }, r))) }), err("role") && _jsx("em", { className: "field-err", children: errors.role })] }), _jsx(Field, { label: tr("Vállalkozás neve (ahogy a cégkivonatban / számlán szerepel)"), error: err("businessName"), children: _jsx("input", { value: d.businessName, onChange: (e) => set({ businessName: e.target.value }), onBlur: () => blur("businessName"), placeholder: tr("pl. Kocsma Kft.") }) }), _jsx(Field, { label: tr("Adószám"), error: err("taxNumber"), ok: tax?.ok ? `Formailag rendben: ${tax.normalized}` : undefined, children: _jsx("input", { value: d.taxNumber, inputMode: "numeric", onChange: (e) => set({ taxNumber: e.target.value }), onBlur: () => blur("taxNumber"), placeholder: "12345678-1-42" }) }), _jsx(Field, { label: tr("Cégjegyzékszám (egyéni vállalkozónál hagyd üresen)"), error: err("companyReg"), ok: d.companyReg && validateCompanyReg(d.companyReg).ok ? "Formailag rendben" : undefined, children: _jsx("input", { value: d.companyReg, onChange: (e) => set({ companyReg: e.target.value }), onBlur: () => blur("companyReg"), placeholder: "01-09-123456" }) }), _jsx(Field, { label: tr("Kapcsolattartó neve"), error: err("contactName"), children: _jsx("input", { value: d.contactName, onChange: (e) => set({ contactName: e.target.value }), onBlur: () => blur("contactName") }) }), _jsx(Field, { label: tr("Telefonszám (csak az ellenőrzéshez)"), error: err("phone"), ok: d.phone && validatePhone(d.phone).ok ? "Rendben" : undefined, children: _jsx("input", { value: d.phone, type: "tel", onChange: (e) => set({ phone: e.target.value }), onBlur: () => blur("phone"), placeholder: "+36 30 123 4567" }) }), _jsxs("div", { className: "sheet-actions", children: [_jsx("button", { className: "btn ghost", onClick: onClose, children: tr("Mégse") }), _jsx("button", { className: "btn primary", onClick: () => {
                                                setTouched({ ...touched, role: true, businessName: true, taxNumber: true, companyReg: true, contactName: true, phone: true });
                                                if (step1Ok)
                                                    setStep(1);
                                            }, children: tr("Tovább") })] })] })), step === 1 && (_jsxs("div", { className: "claim-body", children: [_jsxs("p", { className: "muted small", children: [tr("Ebből látjuk, hogy a hely valóban a te kezedben van. Kell legalább egy helyszíni fotó, és egy blokk/számla a hely nevével vagy egy cégkivonat. JPG, PNG, WebP vagy PDF, fájlonként max. 5 MB, összesen"), " ", UPLOAD_LIMITS.maxFiles, " ", tr("fájl.")] }), _jsx("input", { ref: fileRef, type: "file", hidden: true, multiple: true, accept: UPLOAD_LIMITS.mimes.join(","), onChange: (e) => onFiles(e.target.files), "aria-label": tr("Igazolás feltöltése") }), UPLOAD_KINDS.map((k) => {
                                    const docs = d.documents.filter((x) => x.kind === k);
                                    return (_jsxs("div", { className: "upload-row", children: [_jsxs("div", { className: "upload-head", children: [_jsx("strong", { children: tr(DOC_KIND_LABELS[k]) }), _jsx("button", { className: "mini", disabled: uploading !== null || d.documents.length >= UPLOAD_LIMITS.maxFiles, onClick: () => pickFile(k), children: uploading === k ? tr("Feltöltés…") : tr("+ Feltöltés") })] }), docs.length > 0 && (_jsx("ul", { className: "doc-list", children: docs.map((x) => (_jsxs("li", { children: [x.previewUrl ? _jsx("img", { src: x.previewUrl, alt: "" }) : _jsx("span", { className: "doc-icon", children: tr("PDF") }), _jsx("span", { className: "doc-name", children: x.name }), _jsx("span", { className: "claim-status uploaded", children: tr("Feltöltve") }), _jsx("button", { className: "icon-btn", "aria-label": tr("{name} törlése", { name: x.name }), onClick: () => set({ documents: d.documents.filter((y) => y.id !== x.id) }), children: "\u2715" })] }, x.id))) }))] }, k));
                                }), uploadErr && _jsx("p", { className: "field-err", children: uploadErr }), !step2Ok && touched.documents && _jsx("p", { className: "field-err", children: documentsError(d.documents) }), _jsxs("p", { className: "fine", children: [tr("🔒 Az igazolásokat csak a Happy Hour Detector ellenőrzője látja, a döntés után"), " ", DOC_RETENTION_DAYS, " ", tr("nappal töröljük őket.")] }), _jsxs("div", { className: "sheet-actions", children: [_jsx("button", { className: "btn ghost", onClick: () => setStep(0), children: tr("Vissza") }), _jsx("button", { className: "btn primary", onClick: () => {
                                                blur("documents");
                                                if (step2Ok)
                                                    setStep(2);
                                            }, children: tr("Tovább") })] })] })), step === 2 && (_jsxs("div", { className: "claim-body", children: [_jsxs("dl", { className: "facts", children: [_jsx("dt", { children: tr("Hely") }), _jsxs("dd", { children: [place.name, " \u00B7 ", place.address] }), _jsx("dt", { children: tr("Szerep") }), _jsx("dd", { children: d.role ? tr(CLAIM_ROLE_LABELS[d.role]) : "–" }), _jsx("dt", { children: tr("Vállalkozás") }), _jsx("dd", { children: d.businessName }), _jsx("dt", { children: tr("Adószám") }), _jsx("dd", { children: tax?.ok ? tax.normalized : d.taxNumber }), d.companyReg && (_jsxs(_Fragment, { children: [_jsx("dt", { children: tr("Cégjegyzékszám") }), _jsx("dd", { children: d.companyReg })] })), _jsx("dt", { children: tr("Kapcsolattartó") }), _jsxs("dd", { children: [d.contactName, " \u00B7 ", d.phone] }), _jsx("dt", { children: tr("Igazolások") }), _jsxs("dd", { children: [d.documents.length, " ", tr("fájl")] })] }), _jsxs("label", { className: "consent", children: [_jsx("input", { type: "checkbox", checked: d.consent, onChange: (e) => set({ consent: e.target.checked }) }), _jsx("span", { children: tr("Kijelentem, hogy jogosult vagyok a hely képviseletére, és a megadott adatok valósak. Tudomásul veszem, hogy a profilt csak ellenőrzés után kapom meg.") })] }), touched.consent && errors.consent && _jsx("p", { className: "field-err", children: errors.consent }), _jsxs("div", { className: "sheet-actions", children: [_jsx("button", { className: "btn ghost", onClick: () => setStep(1), children: tr("Vissza") }), _jsx("button", { className: "btn primary", disabled: busy, onClick: submit, children: busy ? tr("Beküldés…") : tr("Igénylés beküldése") })] })] }))] }))] }) }));
}
function Field({ label, error, ok, children }) {
    return (_jsxs("label", { className: `field ${error ? "invalid" : ""}`, children: [_jsx("span", { children: label }), children, error ? _jsx("em", { className: "field-err", children: error }) : ok ? _jsxs("em", { className: "field-ok", children: ["\u2713 ", ok] }) : null] }));
}
