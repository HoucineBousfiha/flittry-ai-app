import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text, TextInput, View, type ViewStyle } from "react-native";

import { Header, SheetButton } from "@/components/auth/AuthSheet";
import { useFieldStyle } from "@/components/auth/PasswordFields";
import { BottomSheet } from "@/components/BottomSheet";
import { OptionRow } from "@/components/onboarding/Surfaces";
import { useOB } from "@/components/onboarding/tokens";
import { useT } from "@/i18n";
import { useAccount } from "@/lib/auth";
import {
  isContentReport,
  MAX_REPORT_IMAGES,
  REPORT_REASONS,
  sendReport,
  type ReportImage,
  type ReportReason,
  type ReportTarget,
} from "@/lib/reports";
import { Fonts, useTheme } from "@/theme";

type Step = "reason" | "details" | "sent";

/**
 * The report form. For content Flittry wrote: pick a reason, then add details (optional). For a
 * problem or an idea: write it. An email is optional (prefilled when signed in). Sent to Sentry.
 */
export function ReportSheet({
  target,
  visible,
  onClose,
}: {
  target: ReportTarget;
  visible: boolean;
  onClose: () => void;
}) {
  const tr = useT();
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      closeLabel={tr.report.close}
    >
      {(dismiss) => <ReportForm target={target} onDone={dismiss} />}
    </BottomSheet>
  );
}

function ReportForm({
  target,
  onDone,
}: {
  target: ReportTarget;
  onDone: () => void;
}) {
  const tr = useT();
  const t = useTheme();
  const ob = useOB();
  const field = useFieldStyle();
  const account = useAccount();
  const s = tr.report;
  const content = isContentReport(target.kind);
  const [step, setStep] = useState<Step>(content ? "reason" : "details");
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [email, setEmail] = useState(account.email ?? "");
  /** Pictures to attach (screenshots), with a local preview. */
  const [images, setImages] = useState<(ReportImage & { uri: string })[]>([]);

  const addPictures = async () => {
    // Photos only: picking from the library then needs no permission on iOS.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: MAX_REPORT_IMAGES - images.length,
      quality: 0.6,
      base64: true,
    }).catch(() => null);
    if (!result || result.canceled) return;
    const picked = result.assets
      .filter((a) => a.base64)
      .map((a, i) => ({
        uri: a.uri,
        base64: a.base64!,
        mimeType: a.mimeType ?? "image/jpeg",
        fileName: a.fileName ?? `screenshot-${images.length + i + 1}.jpg`,
      }));
    setImages((now) => [...now, ...picked].slice(0, MAX_REPORT_IMAGES));
  };

  const canSend = content ? !!reason : details.trim().length > 0;
  const send = () => {
    if (!canSend) return;
    sendReport(
      { ...target, reason: reason ?? undefined, details, email },
      images,
    );
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    setStep("sent");
  };

  if (step === "sent") {
    return (
      <Header
        title={s.sentTitle}
        subtitle={s.sentSubtitle}
        icon="checkmark.seal.fill"
      >
        <SheetButton label={s.close} kind="primary" onPress={onDone} />
      </Header>
    );
  }

  if (step === "reason") {
    return (
      <Header
        title={s.contentTitle}
        subtitle={s.contentSubtitle}
        icon="flag.fill"
      >
        <View style={{ gap: ob.space.xs + 2 }}>
          {REPORT_REASONS.map((r) => (
            <OptionRow
              key={r}
              compact
              label={s.reasons[r]}
              selected={reason === r}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setReason(r);
                setStep("details");
              }}
            />
          ))}
        </View>
      </Header>
    );
  }

  const title = content
    ? s.detailsTitle
    : target.kind === "idea"
      ? s.ideaTitle
      : s.problemTitle;
  const subtitle =
    content && reason
      ? s.reasons[reason]
      : target.kind === "idea"
        ? s.ideaSubtitle
        : s.problemSubtitle;
  const placeholder = content
    ? s.detailsPlaceholder
    : target.kind === "idea"
      ? s.ideaPlaceholder
      : s.problemPlaceholder;

  return (
    <Header
      title={title}
      subtitle={subtitle}
      icon={
        content
          ? "flag.fill"
          : target.kind === "idea"
            ? "lightbulb.fill"
            : "ladybug.fill"
      }
    >
      <TextInput
        value={details}
        onChangeText={setDetails}
        autoFocus={!content}
        multiline
        maxLength={1000}
        placeholder={placeholder}
        placeholderTextColor={t.inkSoft}
        selectionColor={t.violetDeep}
        accessibilityLabel={placeholder}
        textAlignVertical="top"
        style={[
          field,
          { height: ob.s(120), paddingTop: ob.s(14), paddingBottom: ob.s(14) },
        ]}
      />
      <Pictures
        images={images}
        onAdd={addPictures}
        onRemove={(i) => setImages((now) => now.filter((_, j) => j !== i))}
      />
      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        placeholder={s.emailPlaceholder}
        placeholderTextColor={t.inkSoft}
        selectionColor={t.violetDeep}
        accessibilityLabel={s.emailPlaceholder}
        style={[field, { fontSize: ob.s(15) }]}
      />
      <SheetButton
        label={s.send}
        kind="primary"
        icon="paperplane.fill"
        onPress={send}
        disabled={!canSend}
      />
      {content && (
        <SheetButton
          label={s.back}
          kind="text"
          onPress={() => setStep("reason")}
        />
      )}
    </Header>
  );
}

/** The attached pictures as small previews (✕ to remove), and "Add a screenshot" while there's room. */
function Pictures({
  images,
  onAdd,
  onRemove,
}: {
  images: { uri: string }[];
  onAdd: () => void;
  onRemove: (index: number) => void;
}) {
  const tr = useT();
  const t = useTheme();
  const ob = useOB();
  const size = ob.s(64);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        flexWrap: "wrap",
        gap: ob.s(10),
      }}
    >
      {images.map((image, i) => (
        <View
          key={image.uri}
          accessible
          accessibilityLabel={tr.report.picture(i + 1)}
        >
          {/* A local preview of the user's own picture (it goes to Sentry, not ImageKit). */}
          <Image
            source={{ uri: image.uri }}
            style={{
              width: size,
              height: size,
              borderRadius: ob.s(14),
              backgroundColor: t.bubble,
            }}
            contentFit="cover"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr.report.removePicture}
            hitSlop={8}
            onPress={() => onRemove(i)}
            style={{
              position: "absolute",
              top: -ob.s(6),
              end: -ob.s(6),
              width: ob.s(22),
              height: ob.s(22),
              borderRadius: 999,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: t.ink,
            }}
          >
            <SymbolView
              name="xmark"
              size={ob.s(10)}
              weight="bold"
              tintColor={t.surfacePage}
            />
          </Pressable>
        </View>
      ))}
      {images.length < MAX_REPORT_IMAGES && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr.report.addPicture}
          onPress={onAdd}
          style={({ pressed }) => ({
            height: size,
            flexGrow: images.length ? 0 : 1,
            minWidth: size,
            paddingHorizontal: ob.s(14),
            borderRadius: ob.s(14),
            borderWidth: 1.5,
            borderStyle: "dashed",
            borderColor: t.rowSelectedBorder,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: ob.s(8),
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <SymbolView
            name="photo.badge.plus"
            size={ob.s(20)}
            tintColor={t.accent}
          />
          {images.length === 0 && (
            <Text
              style={{
                fontFamily: Fonts.bodyBold,
                fontSize: ob.s(15),
                color: t.accent,
              }}
            >
              {tr.report.addPicture}
            </Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

/**
 * A small "⚑ Report" button for anything Flittry wrote. Opens the report form for `target`.
 */
export function ReportLink({
  target,
  style,
}: {
  target: ReportTarget;
  style?: ViewStyle;
}) {
  const tr = useT();
  const t = useTheme();
  const ob = useOB();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr.report.a11y}
        hitSlop={10}
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setOpen(true);
        }}
        style={({ pressed }) => [
          {
            flexDirection: "row",
            alignItems: "center",
            gap: ob.s(4),
            paddingVertical: ob.s(2),
            opacity: pressed ? 0.5 : 0.8,
          },
          style,
        ]}
      >
        <SymbolView
          name="flag"
          size={ob.s(12)}
          weight="semibold"
          tintColor={t.inkMuted}
        />
        <Text
          style={{
            fontFamily: Fonts.bodySemi,
            fontSize: ob.s(12.5),
            color: t.inkMuted,
          }}
        >
          {tr.report.link}
        </Text>
      </Pressable>
      {open && (
        <ReportSheet target={target} visible onClose={() => setOpen(false)} />
      )}
    </>
  );
}
