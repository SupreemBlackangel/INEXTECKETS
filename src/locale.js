const english = new Map([
  ["نوع الطلب غير مدعوم", "Unsupported request content type."],
  ["حجم الطلب أكبر من المسموح", "The request is too large."],
  ["طلب غير صالح", "Invalid request."],
  ["البريد الإلكتروني", "Email address"],
  ["البريد الإلكتروني غير صالح", "Enter a valid email address."],
  ["الاسم", "Name"],
  ["الصلاحية غير صالحة", "Select a valid role."],
  [
    "هذه العملية متاحة للمدير فقط",
    "Only administrators can perform this action.",
  ],
  ["اختر شهرًا صحيحًا", "Select a valid month."],
  ["السنة خارج النطاق", "The year is outside the allowed range."],
  ["عنوان الموقع غير مسموح", "This site address is not allowed."],
  [
    "تعذر التحقق من مصدر الطلب؛ أعد تحميل الصفحة",
    "Could not verify the request origin. Reload the page and try again.",
  ],
  ["سجّل الدخول للمتابعة", "Sign in to continue."],
  ["البريد مسجل مسبقًا", "This email address is already registered."],
  [
    "رمز تسجيل الموظفين غير صالح. اطلب رمزًا ساريًا من مدير النظام.",
    "Invalid employee registration code. Ask your administrator for an active code.",
  ],
  [
    "لا يمكنك تغيير صلاحيات حسابك من هنا",
    "You cannot change your own role here.",
  ],
  ["المستخدم غير موجود", "User not found."],
  ["حالة المستخدم غير صالحة", "Select a valid user status."],
  [
    "أعد تعيين تذاكر الفني المفتوحة أولًا",
    "Reassign this technician’s open tickets first.",
  ],
  ["عنوان التذكرة (حتى 200 حرف)", "Ticket title (up to 200 characters)"],
  [
    "وصف المشكلة (حتى 10000 حرف)",
    "Problem description (up to 10,000 characters)",
  ],
  ["الأولوية غير صالحة", "Select a valid priority."],
  ["الحالة غير صالحة", "Select a valid status."],
  ["عبارة البحث طويلة", "The search query is too long."],
  [
    "التذكرة غير موجودة أو ليست ضمن صلاحياتك",
    "The ticket is missing or you do not have access.",
  ],
  ["أعد تحميل التذكرة قبل الحفظ", "Reload the ticket before saving."],
  [
    "تم تعديل التذكرة بواسطة مستخدم آخر؛ أعد فتحها",
    "Another user updated the ticket. Reopen it to see their changes.",
  ],
  [
    "أعد فتح التذكرة قبل تعيين الفني",
    "Reopen the ticket before assigning a technician.",
  ],
  ["اختر فنيًا صحيحًا", "Select a valid technician."],
  ["اختر فنيًا نشطًا", "Select an active technician."],
  [
    "عيّن فنيًا بديلًا أثناء المعالجة",
    "Assign a replacement technician while the ticket is in progress.",
  ],
  [
    "إعادة الفتح متاحة لمقدم الطلب أو المدير",
    "Only the requester or an administrator can reopen this ticket.",
  ],
  ["سبب إعادة الفتح", "Reason for reopening"],
  [
    "تغيير الحالة متاح للفني المعين أو المدير",
    "Only the assigned technician or an administrator can change the status.",
  ],
  ["عيّن فنيًا قبل بدء المعالجة", "Assign a technician before starting work."],
  [
    "الإغلاق متاح للفني المعين أو المدير",
    "Only the assigned technician or an administrator can close this ticket.",
  ],
  ["وصف الحل قبل الإغلاق", "Resolution before closing"],
  ["انتقال الحالة غير مسموح", "This status change is not allowed."],
  ["لم تحدد تغييرًا للحفظ", "Select a change to save."],
  [
    "لا يمكنك تعديل هذه التذكرة أو حذفها",
    "You cannot edit or remove this ticket.",
  ],
  [
    "لا يمكنك تغيير مرفقات هذه التذكرة",
    "You cannot change attachments on this ticket.",
  ],
  ["اسم المرفق", "Attachment name"],
  ["المرفق غير موجود", "Attachment not found."],
  ["صيغة المرفق غير مدعومة", "Unsupported attachment format."],
  ["حجم المرفق أكبر من 1 ميغابايت", "The attachment exceeds 1 MB."],
  [
    "تعذر إضافة المرفق. أعد تحميل التذكرة وتحقق من حد المرفقات",
    "Could not add the attachment. Reload the ticket and check the attachment limit.",
  ],
  ["احفظ كل تغيير على حدة", "Save each change separately."],
  [
    "تم تعديل التذكرة؛ أعد تحميلها",
    "The ticket has changed. Reload it and try again.",
  ],
  [
    "التقرير يتجاوز 10000 تذكرة؛ يلزم تصدير إداري مخصص",
    "This report exceeds 10,000 tickets and requires a custom administrator export.",
  ],
  ["الصفحة المطلوبة غير موجودة", "The requested page was not found."],
  [
    "تعذر إتمام العملية؛ حاول لاحقًا",
    "The operation could not be completed. Try again later.",
  ],
  ["كلمة المرور (12 إلى 128 حرفًا)", "Password (12 to 128 characters)"],
  ["تم إعداد النظام مسبقًا", "The system has already been set up."],
  [
    "محاولات كثيرة؛ انتظر 15 دقيقة ثم حاول مجددًا",
    "Too many attempts. Wait 15 minutes and try again.",
  ],
  [
    "البريد الإلكتروني أو كلمة المرور غير صحيحة",
    "The email address or password is incorrect.",
  ],
  [
    "إعداد الاستضافة وتسجيل الدخول المؤسسي غير مكتمل",
    "Hosting and organization sign-in are not fully configured.",
  ],
  ["تقرير شهر", "Monthly report"],
  ["المنطقة الزمنية", "Time zone"],
  ["تذاكر منشأة", "Tickets created"],
  ["عمليات إغلاق", "Closures"],
  ["عمليات إعادة فتح", "Reopenings"],
  ["غير مغلقة في نهاية الشهر", "Unclosed at month end"],
  ["الرقم", "Number"],
  ["العنوان", "Title"],
  ["الوصف", "Description"],
  ["الأولوية", "Priority"],
  ["الحالة الحالية", "Current status"],
  ["مقدم الطلب", "Requester"],
  ["الفني", "Technician"],
  ["تاريخ الإنشاء", "Created"],
  ["آخر إغلاق", "Last closed"],
  ["منخفضة", "Low"],
  ["عادية", "Normal"],
  ["عالية", "High"],
  ["عاجلة", "Urgent"],
  ["مفتوحة", "Open"],
  ["قيد المعالجة", "In progress"],
  ["مغلقة", "Closed"],
]);

export function translateFor(request) {
  const preferredLanguage = request.headers
    .get("accept-language")
    ?.split(",")[0];
  const isEnglish = /^en(?:[-;]|$)/i.test(preferredLanguage?.trim() ?? "");
  return (message) => {
    if (!isEnglish) return message;
    const fieldPrefix = "تحقق من ";
    if (message.startsWith(fieldPrefix)) {
      const field = message.slice(fieldPrefix.length);
      return `Check this field: ${english.get(field) ?? field}.`;
    }
    return english.get(message) ?? message;
  };
}
