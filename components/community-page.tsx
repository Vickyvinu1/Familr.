"use client";

import { DotsThreeIcon } from "@phosphor-icons/react/dist/ssr/DotsThree";
import Link from "next/link";
import { useState } from "react";
import { search } from "@/lib/domain/fit";
import { POST_KINDS, type Community, type Post, type PostKind, type Reply } from "@/lib/domain/social-types";
import { NO_PREFERENCES } from "@/lib/domain/types";
import { communityScene } from "@/lib/scenes";
import { Avatar } from "./avatar";
import { ConfirmButton } from "./confirm-button";
import { useFamilr } from "./familr-provider";
import { CheckField, SelectField, WordsField } from "./fields";
import { Loading } from "./loading";
import { PageHead } from "./scene";
import { PlanPreview } from "./previews";
import { Block, Report } from "./safety";
import { formatWhen } from "./when";

export function CommunityPage({ id }: { id: string }) {
  const { state, actions, meta } = useFamilr();
  if (!meta.ready) return <Loading />;
  const community = state.social.communities.find((each) => each.id === id);
  if (!community) {
    return (
      <div className="page narrow">
        <h1>We couldn’t find this community</h1>
        <Link className="button" href="/community">See all communities</Link>
      </div>
    );
  }
  const blocked = new Set(state.social.blocked.map((person) => person.id));
  const posts = state.social.posts.filter((post) => post.communityId === id && !blocked.has(post.authorId));
  const plans = community.interest ? search(state, { ...NO_PREFERENCES, interests: [community.interest], locality: community.locality }).plans.slice(0, 2) : [];
  return (
    <div className="page narrow">
      <PageHead scene={communityScene(community)} title={community.name}>
        <p className="lede">{community.about}</p>
      </PageHead>
      {community.joined ? <Write community={community} /> : (
        <section className="panel panel-butter">
          <p>Join to post or reply. You can leave whenever you like.</p>
          <button type="button" className="button" onClick={() => actions.run({ type: "join-community", id }, { success: `You’ve joined ${community.name}.` })}>Join this community</button>
        </section>
      )}
      <section>
        <h2>Recent posts</h2>
        {posts.length ? (
          <ul className="cards posts">{posts.map((post) => <PostItem key={post.id} post={post} joined={community.joined} blocked={blocked} />)}</ul>
        ) : <p>Nothing here yet. A practical question is a good way to start.</p>}
      </section>
      {community.interest ? (
        <section>
          <h2>Do it together</h2>
          {plans.length ? <ul className="previews">{plans.map((plan) => <PlanPreview key={plan.id} plan={plan} />)}</ul> : <p>Nobody has planned anything yet.</p>}
          <Link className="button button-outline" href="/create">Make a plan</Link>
        </section>
      ) : null}
      {community.joined ? (
        <section>
          <ConfirmButton
            question={`Leave ${community.name}? What you’ve written stays.`} confirmLabel="Leave" keepLabel="Stay"
            onConfirm={() => actions.run({ type: "leave-community", id }, { success: "You’ve left." })}
          >
            Leave this community
          </ConfirmButton>
        </section>
      ) : null}
    </div>
  );
}

function Write({ community }: { community: Community }) {
  const { actions } = useFamilr();
  const [kind, setKind] = useState<PostKind>("question");
  const [body, setBody] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const hidden = anonymous && kind !== "appreciation";
  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        actions.run({ type: "post", communityId: community.id, kind, body, anonymous: hidden }, { success: "Posted.", onDone: () => { setBody(""); setAnonymous(false); } });
      }}
    >
      <h2>Write something</h2>
      <SelectField label="Kind of post" value={kind} options={POST_KINDS} onChange={(value) => value && setKind(value)} />
      <WordsField label="Your post" value={body} max={1000} onValue={setBody} hint="Anyone can read this, also without an account. Leave out phone numbers and addresses." />
      {kind === "appreciation" ? null : <CheckField checked={anonymous} onChange={setAnonymous}>Post without my name</CheckField>}
      <p className="hint">{hidden ? "Members won’t see who you are. The safety team can, if someone reports the post." : "Members see your first name."} To ask one person privately, <Link href="/buddy">find a City Buddy</Link>.</p>
      <button className="button" type="submit">Post</button>
    </form>
  );
}

function PostItem({ post, joined, blocked }: { post: Post; joined: boolean; blocked: Set<string> }) {
  const { state, actions } = useFamilr();
  const [body, setBody] = useState("");
  return (
    <li>
      <div className="byline">
        <Avatar name={post.mine && !post.anonymous ? (state.member?.name ?? "You") : post.author} id={post.mine ? "you" : post.authorId || "member"} />
        <div>
          <h3>{POST_KINDS[post.kind]} from {post.mine ? (post.anonymous ? "you, without your name" : "you") : post.author === "A member" ? "a member" : post.author}</h3>
          <p className="muted">{formatWhen(post.at)}</p>
        </div>
      </div>
      <p className="body">{post.body}</p>
      {post.replies.length ? (
        <ul className="replies">{post.replies.filter((reply) => !blocked.has(reply.authorId)).map((reply) => <ReplyItem key={reply.id} post={post} reply={reply} />)}</ul>
      ) : null}
      {joined ? (
        <details className="more">
          <summary>Reply</summary>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              actions.run({ type: "reply", postId: post.id, body }, { success: "Reply sent.", onDone: () => setBody("") });
            }}
          >
            <WordsField label="Your reply" value={body} max={1000} rows={3} onValue={setBody} hint={post.mine && post.anonymous ? "This shows as “The person who asked”." : "Members see your first name."} />
            <button className="button" type="submit">Send reply</button>
          </form>
        </details>
      ) : null}
      {post.mine ? (
        <ConfirmButton question="Delete this post and its replies?" confirmLabel="Delete it" keepLabel="Keep it" onConfirm={() => actions.run({ type: "remove", kind: "post", id: post.id }, { success: "Deleted." })}>Delete post</ConfirmButton>
      ) : (
        <Safety kind="post" id={post.id} authorId={post.authorId} author={post.author} />
      )}
    </li>
  );
}

function ReplyItem({ post, reply }: { post: Post; reply: Reply }) {
  const { state, actions } = useFamilr();
  const own = reply.authorId === "you";
  return (
    <li>
      <div className="byline"><Avatar name={own ? (state.member?.name ?? "You") : reply.author} id={reply.authorId || "member"} /><p><strong>{own ? "You" : reply.author}</strong> <span className="muted">{formatWhen(reply.at)}</span></p></div>
      <p className="body">{reply.body}</p>
      {reply.helpful ? <p className="muted">{post.mine ? "You found this helpful" : "The person who asked found this helpful"}</p> : null}
      {post.mine && !own && !reply.helpful ? (
        <button type="button" className="button button-outline" onClick={() => actions.run({ type: "mark-helpful", replyId: reply.id }, { success: `Thanked. This counts as a contribution for ${reply.author}.` })}>This helped</button>
      ) : null}
      {own ? (
        <ConfirmButton question="Delete this reply?" confirmLabel="Delete it" keepLabel="Keep it" onConfirm={() => actions.run({ type: "remove", kind: "reply", id: reply.id }, { success: "Deleted." })}>Delete reply</ConfirmButton>
      ) : <Safety kind="reply" id={reply.id} authorId={reply.authorId} author={reply.author} />}
    </li>
  );
}

function Safety({ kind, id, authorId, author }: { kind: "post" | "reply"; id: string; authorId: string; author: string }) {
  const { state } = useFamilr();
  if (!state.member) return null;
  return (
    <details className="more safety">
      <summary aria-label="Something wrong?"><DotsThreeIcon size={24} weight="bold" aria-hidden="true" /></summary>
      <div className="more-body">
        <Report kind={kind} id={id} label={`Report this ${kind}`} />
        {authorId && state.people[authorId] ? <Block id={authorId} name={author} /> : null}
      </div>
    </details>
  );
}
