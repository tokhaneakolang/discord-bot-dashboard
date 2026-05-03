const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField } = require('discord.js');
const express = require('express');
const session = require('express-session');
const path = require('path');
const bcrypt = require('bcrypt');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('.'));

app.use(session({
    secret: 'your-secret-key-2024',
    resave: true,
    saveUninitialized: true,
    cookie: { 
        secure: false,
        maxAge: 24 * 60 * 60 * 1000,
        httpOnly: true
    }
}));

const TOKEN = process.env.BOT_TOKEN;
const PORT = process.env.PORT || 3000;

const ADMIN_USERNAME = 'khane';
const ADMIN_PASSWORD = 'khanelang';

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessages
    ]
});

const embedConfigs = new Map();

client.once('ready', () => {
    console.log(`✅ Bot online as ${client.user.tag}`);
    console.log(`📊 Serving ${client.guilds.cache.size} servers`);
});

client.on('ready', async () => {
    const commands = [
        {
            name: 'setup',
            description: 'Setup custom embed for this server (Admin only)',
            options: [
                { name: 'title', type: 3, description: 'Embed title', required: true },
                { name: 'description', type: 3, description: 'Embed description', required: true },
                { name: 'button_text', type: 3, description: 'Button label', required: true },
                { name: 'button_url', type: 3, description: 'Button link URL', required: true },
                { name: 'color', type: 3, description: 'Hex color', required: false }
            ]
        },
        {
            name: 'embed',
            description: 'Show the custom embed for this server'
        },
        {
            name: 'verify',
            description: 'Verify yourself',
            options: [
                { name: 'role', type: 3, description: 'Role ID', required: false }
            ]
        },
        {
            name: 'admin',
            description: 'View all members (Admin only)'
        },
        {
            name: 'status',
            description: 'Check bot status'
        }
    ];

    await client.application.commands.set(commands);
    console.log('✅ Slash commands registered');
});

client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === 'status') {
        const embed = new EmbedBuilder()
            .setTitle('🤖 Bot Status')
            .setDescription(`✅ Bot is online!\n📊 Servers: ${client.guilds.cache.size}\n⏱️ Uptime: ${Math.floor(process.uptime())} seconds`)
            .setColor('#23a55a');
        await interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (interaction.commandName === 'setup') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return interaction.reply({ content: '❌ You need Admin permissions!', ephemeral: true });
        }

        const title = interaction.options.getString('title');
        const description = interaction.options.getString('description');
        const buttonText = interaction.options.getString('button_text');
        const buttonUrl = interaction.options.getString('button_url');
        const color = interaction.options.getString('color') || '#5865f2';

        embedConfigs.set(interaction.guildId, {
            title, description, buttonText, buttonUrl, color,
            setupBy: interaction.user.id,
            setupAt: new Date().toISOString()
        });

        const embed = new EmbedBuilder()
            .setTitle('✅ Embed Configured!')
            .setDescription(`Use \`/embed\` to display it.`)
            .setColor('#23a55a');

        await interaction.reply({ embeds: [embed], ephemeral: true });
    }

    if (interaction.commandName === 'embed') {
        const config = embedConfigs.get(interaction.guildId);
        
        if (!config) {
            return interaction.reply({ 
                content: '❌ No embed configured. Run `/setup` first.',
                ephemeral: true 
            });
        }

        const embed = new EmbedBuilder()
            .setTitle(config.title)
            .setDescription(config.description)
            .setColor(config.color);

        const button = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setLabel(config.buttonText)
                    .setStyle(ButtonStyle.Link)
                    .setURL(config.buttonUrl)
            );

        await interaction.reply({ embeds: [embed], components: [button] });
    }

    if (interaction.commandName === 'verify') {
        const roleId = interaction.options.getString('role');
        
        if (roleId) {
            const role = interaction.guild.roles.cache.get(roleId);
            if (role) {
                await interaction.member.roles.add(role);
                await interaction.reply({ content: `✅ Verified! You got ${role.name} role.`, ephemeral: true });
            } else {
                await interaction.reply({ content: `✅ Verified!`, ephemeral: true });
            }
        } else {
            await interaction.reply({ content: `✅ Verified!`, ephemeral: true });
        }
    }

    if (interaction.commandName === 'admin') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return interaction.reply({ content: '❌ Admin only!', ephemeral: true });
        }

        const members = await interaction.guild.members.fetch();
        const membersList = members.map(m => `${m.user.tag}`).join('\n');
        const memberDisplay = membersList.length > 1900 ? membersList.substring(0, 1900) + '...' : membersList;
        
        const embed = new EmbedBuilder()
            .setTitle(`👥 Members in ${interaction.guild.name}`)
            .setDescription(`Total: ${members.size} members\n\n${memberDisplay}`)
            .setColor('#5865f2');

        await interaction.reply({ embeds: [embed], ephemeral: true });
    }
});

app.get('/api/stats', (req, res) => {
    if (!req.session.isAdmin) return res.status(401).json({ error: 'Unauthorized' });
    const servers = client.guilds.cache.map(g => ({
        id: g.id,
        name: g.name,
        memberCount: g.memberCount
    }));
    res.json({ servers, totalMembers: servers.reduce((a,b) => a + b.memberCount, 0), totalServers: servers.length });
});

app.get('/api/embeds', (req, res) => {
    if (!req.session.isAdmin) return res.status(401).json({ error: 'Unauthorized' });
    const embeds = Array.from(embedConfigs.entries()).map(([serverId, config]) => ({ serverId, ...config }));
    res.json(embeds);
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
        req.session.isAdmin = true;
        res.json({ success: true });
    } else {
        res.status(401).json({ error: 'Invalid credentials' });
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

app.get('/api/check-auth', (req, res) => {
    res.json({ isAdmin: req.session.isAdmin || false });
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'dashboard.html'));
});

app.listen(PORT, () => {
    console.log(`🌐 Dashboard: http://localhost:${PORT}`);
});

client.login(TOKEN);