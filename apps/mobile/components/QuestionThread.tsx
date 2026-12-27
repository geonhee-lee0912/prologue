import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { NEWS_REACTION_KEYS, NEWS_REACTIONS, reactionTally, type NewsReaction } from '@prologue/shared';
import { exampleComments, type AnonymousGender, type newsQuestions } from '../mock/news-questions';
import { MAX_QUESTION_REPLY, useAppStore } from '../state/app-store';
import { SPACE, TYPE, RADIUS } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text, TextInput } from './AppText';

const GENDER_LABEL: Record<AnonymousGender, string> = { female: '여성', male: '남성' };
/** 남의 익명 글 머리 — 성별만 보이고 연령대는 두지 않는다 (컨셉 v2 7장) */
const anonymousByline = (gender: AnonymousGender) => `익명 · ${GENDER_LABEL[gender]}`;
const NO_REACTIONS: NewsReaction[] = [];

/** 달린 반응만 많은 순으로 칩으로 보이고, ＋를 누르면 고르는 판이 열린다. 한 사람이 여러 개 달 수 있다 */
function ReactionBar({ questionId, answerKey, others }: {
  questionId: string; answerKey: string; others: Partial<Record<NewsReaction, number>>;
}) {
  const t = useTheme();
  const [picking, setPicking] = useState(false);
  const mine = useAppStore(s => s.questionActivity[questionId]?.reactions[answerKey] ?? NO_REACTIONS);
  const toggle = useAppStore(s => s.toggleQuestionReaction);
  const tally = reactionTally(others, mine);
  return <View style={styles.reactions}>
    <View style={styles.chips}>
      {tally.map(({ key, count, mine: chosen }) => <Pressable key={key} accessibilityRole="button"
        accessibilityState={{ selected: chosen }}
        accessibilityLabel={`${NEWS_REACTIONS[key].label} ${count}개${chosen ? ', 내가 남긴 반응' : ''}`}
        onPress={() => toggle(questionId, answerKey, key)}
        style={[styles.chip, { backgroundColor: t.fill, borderColor: chosen ? t.mark : t.fill }]}>
        <Text style={TYPE.supporting}>{NEWS_REACTIONS[key].emoji}</Text>
        <Text style={[TYPE.supporting, { color: chosen ? t.mark : t.sub }]}>{count}</Text>
      </Pressable>)}
      <Pressable accessibilityRole="button" accessibilityLabel={picking ? '반응 고르기 닫기' : '반응 남기기'}
        accessibilityState={{ expanded: picking }} onPress={() => setPicking(!picking)}
        style={[styles.chip, { borderColor: t.line }]}>
        <Ionicons name={picking ? 'close' : 'happy-outline'} size={16} color={t.sub} />
        {!picking && <Ionicons name="add" size={12} color={t.sub} />}
      </Pressable>
    </View>
    {picking && <View style={[styles.picker, { backgroundColor: t.fill }]}>
      {NEWS_REACTION_KEYS.map(key => {
        const chosen = mine.includes(key);
        return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: chosen }}
          accessibilityLabel={NEWS_REACTIONS[key].label + (chosen ? ' 취소' : '')}
          onPress={() => { toggle(questionId, answerKey, key); setPicking(false); }}
          style={[styles.pick, chosen && { backgroundColor: t.bg, borderColor: t.mark }]}>
          <Text style={styles.pickEmoji}>{NEWS_REACTIONS[key].emoji}</Text>
        </Pressable>;
      })}
    </View>}
  </View>;
}

function ReportMenu({ kind, onReport }: { kind: '답변' | '댓글'; onReport: () => void }) {
  const [open, setOpen] = useState(false);
  const t = useTheme();
  return <View style={styles.controls}>
    {open && <Pressable accessibilityRole="button" onPress={() => { setOpen(false); onReport(); }} style={styles.action}>
      <Text style={[TYPE.supporting, { color: t.danger }]}>{kind} 신고하기</Text>
    </Pressable>}
    <Pressable accessibilityRole="button" accessibilityLabel={kind + ' 더보기'} accessibilityState={{ expanded: open }}
      onPress={() => setOpen(!open)} style={styles.action}>
      <Ionicons name="ellipsis-horizontal" size={18} color={t.sub} />
    </Pressable>
  </View>;
}

function OwnPost({ kind, text, onSave, onDelete, children }: {
  kind: '댓글' | '답변'; text: string; onSave: (value: string) => void; onDelete: () => void; children?: React.ReactNode;
}) {
  const t = useTheme();
  const [mode, setMode] = useState<'read' | 'menu' | 'edit' | 'delete'>('read');
  const [draft, setDraft] = useState('');
  const editing = mode === 'edit';
  function save() {
    if (!draft.trim()) return;
    onSave(draft);
    setMode('read');
    Keyboard.dismiss();
  }
  return <>
    <View style={styles.byline}>
      <Text style={[kind === '댓글' ? TYPE.supporting : TYPE.action, { color: t.sub }]}>내 {kind} · 익명</Text>
      {editing ? <Pressable accessibilityRole="button" onPress={() => setMode('read')} style={styles.action}>
        <Text style={[TYPE.action, { color: t.sub }]}>취소</Text>
      </Pressable> : <Pressable accessibilityRole="button" accessibilityLabel={`내 ${kind} 더보기`}
        accessibilityState={{ expanded: mode === 'menu' }} onPress={() => setMode(mode === 'read' ? 'menu' : 'read')} style={styles.action}>
        <Ionicons name="ellipsis-horizontal" size={20} color={t.sub} />
      </Pressable>}
    </View>
    {editing ? <View style={[styles.compose, { backgroundColor: t.fill }]}>
      <TextInput accessibilityLabel={`내 ${kind} 수정`} autoFocus value={draft} onChangeText={setDraft}
        maxLength={MAX_QUESTION_REPLY} style={[styles.input, { color: t.ink }]} returnKeyType="done" onSubmitEditing={save} />
      <Pressable accessibilityRole="button" accessibilityLabel="수정 저장" disabled={!draft.trim()} onPress={save} style={styles.action}>
        <Text style={[TYPE.action, { color: draft.trim() ? t.mark : t.sub }]}>저장</Text>
      </Pressable>
    </View> : <Text style={[TYPE.body, { color: t.ink }]}>{text}</Text>}
    {mode === 'menu' && <View style={styles.actions}>
      <Pressable accessibilityRole="button" onPress={() => { setDraft(text); setMode('edit'); }} style={styles.action}>
        <Text style={[TYPE.action, { color: t.ink }]}>수정하기</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => setMode('delete')} style={styles.action}>
        <Text style={[TYPE.action, { color: t.danger }]}>삭제하기</Text>
      </Pressable>
    </View>}
    {mode === 'delete' && <View style={[styles.confirm, { backgroundColor: t.fill }]}>
      <Text style={[TYPE.label, { color: t.ink }]}>이 {kind}을 지울까요?</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => setMode('read')} style={styles.action}>
          <Text style={[TYPE.action, { color: t.sub }]}>취소</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onDelete} style={styles.action}>
          <Text style={[TYPE.action, { color: t.danger }]}>삭제</Text>
        </Pressable>
      </View>
    </View>}
    {!editing && children}
  </>;
}

function AnswerDiscussion({ questionId, answerKey, initiallyOpen, children }: {
  questionId: string; answerKey: string; initiallyOpen?: boolean; children?: React.ReactNode;
}) {
  const router = useRouter();
  const t = useTheme();
  const [open, setOpen] = useState(!!initiallyOpen);
  const [draft, setDraft] = useState('');
  const mine = useAppStore(s => s.questionActivity[questionId]?.comments?.[answerKey]);
  const add = useAppStore(s => s.addQuestionComment);
  const change = useAppStore(s => s.changeOwnComment);
  const others = exampleComments[questionId]?.[answerKey] ?? [];
  const count = others.length + (mine?.length ?? 0);
  function submit() {
    if (!draft.trim()) return;
    add(questionId, answerKey, draft);
    setDraft('');
    Keyboard.dismiss();
  }
  return <View>
    <View style={[styles.controls, styles.top]}>
      <View style={styles.flex}>{children}</View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={[styles.action, styles.like]} onPress={() => setOpen(!open)}>
        <Ionicons name="chatbubble-outline" size={16} color={t.sub} />
        <Text style={[TYPE.supporting, { color: t.sub }]}>{count ? '댓글 ' + count : '댓글 달기'}</Text>
      </Pressable>
    </View>
    {open && <View style={[styles.discussion, { borderColor: t.line }]}>
      {others.map(comment => <View key={comment.key}>
        <View style={styles.byline}>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{anonymousByline(comment.gender)}</Text>
          <ReportMenu kind="댓글" onReport={() => router.push({ pathname: '/report', params: {
            question: questionId, answer: answerKey, comment: comment.key,
          } })} />
        </View>
        <Text style={[TYPE.body, { color: t.ink }]}>{comment.text}</Text>
      </View>)}
      {mine?.map(comment => <View key={comment.key} style={styles.ownComment}>
        <OwnPost kind="댓글" text={comment.text} onSave={text => change(questionId, answerKey, comment.key, { text })}
          onDelete={() => change(questionId, answerKey, comment.key, 'delete')} />
      </View>)}
      <View style={[styles.compose, { backgroundColor: t.fill }]}>
        <TextInput accessibilityLabel="익명 댓글 입력" placeholder="익명으로 댓글 남기기" placeholderTextColor={t.sub}
          style={[styles.input, { color: t.ink }]} value={draft} onChangeText={setDraft}
          maxLength={MAX_QUESTION_REPLY} returnKeyType="done" onSubmitEditing={submit} />
        <Pressable accessibilityRole="button" accessibilityLabel="댓글 게시" style={styles.action} disabled={!draft.trim()} onPress={submit}>
          <Text style={[TYPE.action, { color: draft.trim() ? t.mark : t.sub }]}>게시</Text>
        </Pressable>
      </View>
    </View>}
  </View>;
}

export function QuestionThread({ question, openAnswer }: { question: (typeof newsQuestions)[number]; openAnswer?: string }) {
  const router = useRouter();
  const t = useTheme();
  const activity = useAppStore(s => s.questionActivity[question.id]);
  const save = useAppStore(s => s.saveQuestionAnswer);
  const remove = useAppStore(s => s.deleteQuestionAnswer);
  const galpiReads = useAppStore(s => s.settings.newsToGalpi !== false);
  const [draft, setDraft] = useState('');
  const canPost = !!draft.trim();

  function submit() {
    if (!canPost) return;
    save(question.id, draft, 'post');
    setDraft('');
    Keyboard.dismiss();
  }

  const composer = <View style={styles.composeBlock}><View style={[styles.compose, { backgroundColor: t.fill }]}>
    <TextInput accessibilityLabel="익명으로 공개할 한 줄 답변"
      placeholder="익명으로 한 줄 남기기"
      placeholderTextColor={t.sub} style={[styles.input, { color: t.ink }]} value={draft} onChangeText={setDraft}
      maxLength={MAX_QUESTION_REPLY} returnKeyType="done" onSubmitEditing={submit} />
    <Pressable accessibilityRole="button" accessibilityLabel="익명으로 게시" disabled={!canPost}
      accessibilityState={{ disabled: !canPost }} onPress={submit} style={styles.action}>
      <Text style={[TYPE.action, { color: canPost ? t.mark : t.sub }]}>게시</Text>
    </Pressable>
  </View>
    {/* 소식에 쓴 답을 갈피도 읽는지 글을 올리는 자리에서 알린다 (컨셉 v2 7장) */}
    <Pressable accessibilityRole="button" accessibilityLabel={galpiReads ? '갈피도 읽어요. 설정에서 바꾸기' : '갈피는 읽지 않아요. 설정에서 바꾸기'}
      onPress={() => router.push('/settings')} style={styles.readNote}>
      <Ionicons name={galpiReads ? 'eye-outline' : 'eye-off-outline'} size={14} color={t.sub} />
      <Text style={[TYPE.caption, { color: t.sub }]}>{galpiReads ? '갈피도 읽어요 · 성별만 보이는 익명' : '갈피는 읽지 않아요 · 성별만 보이는 익명'}</Text>
    </Pressable>
  </View>;

  return <View style={styles.section}>
    <Text accessibilityRole="header" style={[TYPE.title, styles.prompt, { color: t.ink }]}>{question.prompt}</Text>
    {!activity?.answer && composer}
    <Text accessibilityRole="header" style={[TYPE.label, styles.listTitle, { color: t.ink }]}>한 줄 답변 {question.replies.length + (activity?.answer ? 1 : 0)}</Text>
    {activity?.answer && <View style={[styles.row, { borderTopColor: t.line }]}>
      <OwnPost kind="답변" text={activity.answer} onSave={text => save(question.id, text, 'edit')}
        onDelete={() => remove(question.id)}>
        <AnswerDiscussion questionId={question.id} answerKey="mine">
          <ReactionBar questionId={question.id} answerKey="mine" others={{}} />
        </AnswerDiscussion>
      </OwnPost>
    </View>}
    {question.replies.map(reply => {
      return <View key={reply.key} style={[styles.row, { borderTopColor: t.line }]}>
        <View style={styles.byline}>
          <Text style={[TYPE.action, { color: t.sub }]}>{anonymousByline(reply.gender)}</Text>
          <ReportMenu kind="답변" onReport={() => router.push({ pathname: '/report', params: {
            question: question.id, answer: reply.key,
          } })} />
        </View>
        <Text style={[TYPE.body, { color: t.ink }]}>{reply.text}</Text>
        <AnswerDiscussion questionId={question.id} answerKey={reply.key} initiallyOpen={openAnswer === reply.key}>
          <ReactionBar questionId={question.id} answerKey={reply.key} others={reply.reactions} />
        </AnswerDiscussion>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m },
  discussion: { borderLeftWidth: 2, paddingLeft: SPACE.m, marginLeft: SPACE.xs, gap: SPACE.s },
  ownComment: { gap: SPACE.xs, paddingVertical: SPACE.s },
  section: { marginHorizontal: SPACE.l, marginVertical: SPACE.m },
  prompt: { marginTop: SPACE.s, marginBottom: SPACE.l },
  compose: { flexDirection: 'row', alignItems: 'center', borderRadius: RADIUS.chip, paddingHorizontal: SPACE.m },
  input: { flex: 1, minWidth: 0, height: 48 },
  action: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACE.l },
  confirm: { borderRadius: RADIUS.chip, paddingHorizontal: SPACE.m, paddingTop: SPACE.m },
  listTitle: { marginTop: SPACE.xl, marginBottom: SPACE.s },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACE.s, paddingBottom: SPACE.l, gap: SPACE.xs },
  byline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  like: { flexDirection: 'row', gap: SPACE.xs },
  top: { alignItems: 'flex-start' },
  composeBlock: { gap: SPACE.xs },
  readNote: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, minHeight: 32, paddingHorizontal: SPACE.xs },
  flex: { flex: 1, minWidth: 0 },
  reactions: { gap: SPACE.s, paddingTop: SPACE.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs },
  chip: { minHeight: 36, minWidth: 44, paddingHorizontal: SPACE.s, borderRadius: RADIUS.pill, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xs },
  picker: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: RADIUS.chip, padding: SPACE.xs },
  pick: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.pill, borderWidth: 1, borderColor: 'transparent' },
  pickEmoji: { fontSize: 22, lineHeight: 28 },
});
