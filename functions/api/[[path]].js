export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  };

  if (request.method === "OPTIONS") return new Response(null, { headers });

  try {
    let body = {};
    if (request.method === "POST") body = await request.json();

    // 1. 账号系统
    if (path === "/api/register") {
      const { eyg, nick, email, pass } = body;
      if (!eyg || !nick || !pass) return new Response(JSON.stringify({ error: "参数不全" }), { status: 400, headers });
      if (await env.USER_DB.get("user_" + eyg)) return new Response(JSON.stringify({ error: "该 EYG 号已被注册" }), { status: 400, headers });
      const avatars = ["🦊", "🐼", "🐯", "🦁", "🐸", "🐙", "🦄", "🐲", "👾", "🤖"];
      const avatar = avatars[Math.floor(Math.random() * avatars.length)];
      await env.USER_DB.put("user_" + eyg, JSON.stringify({ eyg, nick, email, pass, avatar }));
      return new Response(JSON.stringify({ msg: "注册成功" }), { status: 200, headers });
    }

    if (path === "/api/login") {
      const { eyg, pass } = body;
      const userStr = await env.USER_DB.get("user_" + eyg);
      if (!userStr) return new Response(JSON.stringify({ error: "用户不存在" }), { status: 400, headers });
      const user = JSON.parse(userStr);
      if (user.pass !== pass) return new Response(JSON.stringify({ error: "密码错误" }), { status: 400, headers });
      const { pass: _, ...safeUser } = user;
      return new Response(JSON.stringify({ msg: "登录成功", user: safeUser }), { status: 200, headers });
    }

    if (path === "/api/reset") {
      const { eyg, nick, newPass } = body;
      const userStr = await env.USER_DB.get("user_" + eyg);
      if (!userStr) return new Response(JSON.stringify({ error: "用户不存在" }), { status: 400, headers });
      const user = JSON.parse(userStr);
      if (user.nick !== nick) return new Response(JSON.stringify({ error: "昵称不匹配" }), { status: 400, headers });
      user.pass = newPass;
      await env.USER_DB.put("user_" + eyg, JSON.stringify(user));
      return new Response(JSON.stringify({ msg: "重置成功" }), { status: 200, headers });
    }

    if (path === "/api/avatar") {
      const { eyg, avatar } = body;
      const userStr = await env.USER_DB.get("user_" + eyg);
      if (!userStr) return new Response(JSON.stringify({ error: "用户不存在" }), { status: 400, headers });
      const user = JSON.parse(userStr);
      user.avatar = avatar;
      await env.USER_DB.put("user_" + eyg, JSON.stringify(user));
      return new Response(JSON.stringify({ msg: "头像更新成功" }), { status: 200, headers });
    }

    if (path === "/api/delete") {
      const { eyg } = body;
      await env.USER_DB.delete("user_" + eyg);
      await env.USER_DB.delete("packs_" + eyg);
      return new Response(JSON.stringify({ msg: "账号已彻底删除" }), { status: 200, headers });
    }

    // 2. 云同步
    if (path === "/api/get_packs") {
      const { eyg } = body;
      const packsStr = await env.USER_DB.get("packs_" + eyg);
      return new Response(JSON.stringify({ packs: packsStr ? JSON.parse(packsStr) : [] }), { status: 200, headers });
    }

    if (path === "/api/save_packs") {
      const { eyg, packs } = body;
      await env.USER_DB.put("packs_" + eyg, JSON.stringify(packs));
      return new Response(JSON.stringify({ msg: "同步成功" }), { status: 200, headers });
    }

    // 3. 社区系统 (支持附件)
    if (path === "/api/community/list") {
      const { type } = body;
      let postsStr = await env.USER_DB.get("community_posts");
      let posts = postsStr ? JSON.parse(postsStr) : [];
      if (type && type !== 'all') posts = posts.filter(p => p.type === type);
      return new Response(JSON.stringify({ posts }), { status: 200, headers });
    }

    if (path === "/api/community/post") {
      // attachedPack 用来存整个数据包的 JSON 数据
      const { type, title, content, author, avatar, attachedPack } = body;
      if (!title || !content) return new Response(JSON.stringify({ error: "标题和内容不能为空" }), { status: 400, headers });

      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const newPost = { 
        id, type, title, author, avatar, time: Date.now(), 
        likes: 0, replyCount: 0,
        hasAttachment: !!attachedPack,
        attachName: attachedPack ? attachedPack.name : null
      };

      // 把正文、回复、附件全存进去
      await env.USER_DB.put("post_" + id, JSON.stringify({ content, replies: [], attachedPack }));

      let postsStr = await env.USER_DB.get("community_posts");
      let posts = postsStr ? JSON.parse(postsStr) : [];
      posts.unshift(newPost);
      if (posts.length > 500) posts = posts.slice(0, 500); 
      
      await env.USER_DB.put("community_posts", JSON.stringify(posts));
      return new Response(JSON.stringify({ msg: "发布成功", post: newPost }), { status: 200, headers });
    }

    if (path === "/api/community/detail") {
      const { id } = body;
      const postStr = await env.USER_DB.get("post_" + id);
      if (!postStr) return new Response(JSON.stringify({ error: "帖子不存在" }), { status: 404, headers });
      return new Response(JSON.stringify({ detail: JSON.parse(postStr) }), { status: 200, headers });
    }

    if (path === "/api/community/reply") {
      const { id, content, author, avatar } = body;
      if (!content) return new Response(JSON.stringify({ error: "回复内容不能为空" }), { status: 400, headers });

      const postStr = await env.USER_DB.get("post_" + id);
      if (!postStr) return new Response(JSON.stringify({ error: "帖子不存在" }), { status: 404, headers });
      
      let detail = JSON.parse(postStr);
      detail.replies.push({ author, avatar, content, time: Date.now() });
      await env.USER_DB.put("post_" + id, JSON.stringify(detail));

      let postsStr = await env.USER_DB.get("community_posts");
      let posts = postsStr ? JSON.parse(postsStr) : [];
      for (let i = 0; i < posts.length; i++) {
        if (posts[i].id === id) {
          posts[i].replyCount = detail.replies.length;
          break;
        }
      }
      await env.USER_DB.put("community_posts", JSON.stringify(posts));
      
      return new Response(JSON.stringify({ msg: "回复成功" }), { status: 200, headers });
    }

    return new Response(JSON.stringify({ error: "接口不存在" }), { status: 404, headers });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
  }
}