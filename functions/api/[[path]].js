// functions/api/[[path]].js
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  const headers = { "Content-Type": "application/json" };
  if (request.method === "OPTIONS") return new Response(null, { headers });

  try {
    let body = {};
    if (request.method === "POST") body = await request.json();

    // 1. 注册接口
    if (path === "/api/register") {
      const { eyg, nick, email, pass } = body;
      if (!eyg || !nick || !pass) return new Response(JSON.stringify({ error: "参数不全" }), { status: 400, headers });

      const existing = await env.USER_DB.get(eyg);
      if (existing) return new Response(JSON.stringify({ error: "该 EYG 号已被注册" }), { status: 400, headers });

      const avatars = ["🦊", "🐼", "🐯", "🦁", "🐸", "🐙", "🦄", "🐲", "👾", "🤖"];
      const avatar = avatars[Math.floor(Math.random() * avatars.length)];
      const userData = { eyg, nick, email, pass, avatar };

      await env.USER_DB.put(eyg, JSON.stringify(userData));
      return new Response(JSON.stringify({ msg: "注册成功" }), { status: 200, headers });
    }

    // 2. 登录接口
    if (path === "/api/login") {
      const { eyg, pass } = body;
      if (!eyg || !pass) return new Response(JSON.stringify({ error: "参数不全" }), { status: 400, headers });

      const userStr = await env.USER_DB.get(eyg);
      if (!userStr) return new Response(JSON.stringify({ error: "用户不存在" }), { status: 400, headers });

      const user = JSON.parse(userStr);
      if (user.pass !== pass) return new Response(JSON.stringify({ error: "密码错误" }), { status: 400, headers });

      const { pass: _, ...safeUser } = user;
      return new Response(JSON.stringify({ msg: "登录成功", user: safeUser }), { status: 200, headers });
    }

    // 3. 忘记密码（重置）接口
    if (path === "/api/reset") {
      const { eyg, nick, newPass } = body;
      const userStr = await env.USER_DB.get(eyg);
      if (!userStr) return new Response(JSON.stringify({ error: "用户不存在" }), { status: 400, headers });

      const user = JSON.parse(userStr);
      if (user.nick !== nick) return new Response(JSON.stringify({ error: "昵称不匹配，无法重置" }), { status: 400, headers });

      user.pass = newPass;
      await env.USER_DB.put(eyg, JSON.stringify(user));
      return new Response(JSON.stringify({ msg: "密码重置成功" }), { status: 200, headers });
    }

    // 4. 更新头像接口
    if (path === "/api/avatar") {
      const { eyg, avatar } = body;
      const userStr = await env.USER_DB.get(eyg);
      if (!userStr) return new Response(JSON.stringify({ error: "用户不存在" }), { status: 400, headers });

      const user = JSON.parse(userStr);
      user.avatar = avatar;
      await env.USER_DB.put(eyg, JSON.stringify(user));
      return new Response(JSON.stringify({ msg: "头像更新成功" }), { status: 200, headers });
    }

    return new Response(JSON.stringify({ error: "接口不存在" }), { status: 404, headers });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
  }
}