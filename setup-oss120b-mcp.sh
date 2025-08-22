#!/bin/bash

# Setup script for OSS 120B PM MCP Server
# This script configures the MCP server for both Claude Code and Cursor

echo "🚀 Setting up OSS 120B PM MCP Server..."

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Get the directory of this script
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

# Check if Ollama is running
echo -e "${BLUE}Checking Ollama status...${NC}"
if curl -s http://localhost:11434/api/tags > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Ollama is running${NC}"
    
    # Check if gpt-oss:120b model is available
    if ollama list 2>/dev/null | grep -q "gpt-oss:120b"; then
        echo -e "${GREEN}✓ OSS 120B model is loaded${NC}"
    else
        echo -e "${YELLOW}⚠ OSS 120B model not found. Please run: ollama pull gpt-oss:120b${NC}"
    fi
else
    echo -e "${YELLOW}⚠ Ollama is not running. Please start Ollama first.${NC}"
fi

# Build the MCP server if needed
if [ ! -d "$SCRIPT_DIR/dist" ]; then
    echo -e "${BLUE}Building MCP server...${NC}"
    cd "$SCRIPT_DIR"
    npm install
    npm run build
    echo -e "${GREEN}✓ MCP server built successfully${NC}"
else
    echo -e "${GREEN}✓ MCP server already built${NC}"
fi

# Function to check and get API key
check_api_key() {
    local key_name=$1
    local current_value=$2
    local env_var=$3
    
    if [ -z "$current_value" ] || [ "$current_value" = "YOUR_${env_var}" ]; then
        echo -e "${YELLOW}⚠ Missing $key_name. Please set $env_var environment variable.${NC}"
        return 1
    fi
    return 0
}

# Check API keys
echo -e "${BLUE}Checking API keys...${NC}"
GITHUB_TOKEN="${GITHUB_TOKEN:-}"
NOTION_API_KEY="${NOTION_API_KEY:-}"
MOTION_API_KEY="${MOTION_API_KEY:-}"
MEM0_API_KEY="${MEM0_API_KEY:-}"

all_keys_valid=true
check_api_key "GitHub Token" "$GITHUB_TOKEN" "GITHUB_TOKEN" || all_keys_valid=false
check_api_key "Notion API Key" "$NOTION_API_KEY" "NOTION_API_KEY" || all_keys_valid=false
check_api_key "Motion API Key" "$MOTION_API_KEY" "MOTION_API_KEY" || all_keys_valid=false
check_api_key "Mem0 API Key" "$MEM0_API_KEY" "MEM0_API_KEY" || all_keys_valid=false

if [ "$all_keys_valid" = true ]; then
    echo -e "${GREEN}✓ All API keys configured${NC}"
fi

# Create MCP configuration
MCP_CONFIG=$(cat <<EOF
{
  "command": "node",
  "args": ["$SCRIPT_DIR/dist/index.js"],
  "env": {
    "OLLAMA_BASE_URL": "http://localhost:11434",
    "OSS_MODEL": "gpt-oss:120b",
    "MEM0_API_KEY": "$MEM0_API_KEY",
    "GITHUB_TOKEN": "$GITHUB_TOKEN",
    "NOTION_API_KEY": "$NOTION_API_KEY",
    "MOTION_API_KEY": "$MOTION_API_KEY",
    "AUTO_SYNC_ON_START": "false",
    "LOG_LEVEL": "info"
  }
}
EOF
)

# Update Claude Code configuration
CLAUDE_CONFIG="$HOME/Library/Application Support/Claude/claude_desktop_config.json"
if [ -f "$CLAUDE_CONFIG" ]; then
    echo -e "${BLUE}Updating Claude Code configuration...${NC}"
    
    # Check if oss-120b-pm already exists
    if jq -e '.mcpServers["oss-120b-pm"]' "$CLAUDE_CONFIG" > /dev/null 2>&1; then
        echo -e "${YELLOW}⚠ OSS 120B PM MCP already configured in Claude Code${NC}"
    else
        # Add the MCP server to Claude config
        jq --argjson mcp "$MCP_CONFIG" '.mcpServers["oss-120b-pm"] = $mcp' "$CLAUDE_CONFIG" > "$CLAUDE_CONFIG.tmp" && mv "$CLAUDE_CONFIG.tmp" "$CLAUDE_CONFIG"
        echo -e "${GREEN}✓ Claude Code configuration updated${NC}"
    fi
else
    echo -e "${YELLOW}⚠ Claude Code configuration not found${NC}"
fi

# Update Cursor configuration
CURSOR_CONFIG="$HOME/Library/Application Support/Cursor/User/mcp/config.json"
CURSOR_DIR=$(dirname "$CURSOR_CONFIG")

if [ ! -d "$CURSOR_DIR" ]; then
    echo -e "${BLUE}Creating Cursor MCP directory...${NC}"
    mkdir -p "$CURSOR_DIR"
fi

if [ -f "$CURSOR_CONFIG" ]; then
    echo -e "${BLUE}Updating Cursor configuration...${NC}"
    
    # Check if oss-120b-pm already exists
    if jq -e '.mcpServers["oss-120b-pm"]' "$CURSOR_CONFIG" > /dev/null 2>&1; then
        echo -e "${YELLOW}⚠ OSS 120B PM MCP already configured in Cursor${NC}"
    else
        # Add the MCP server to Cursor config
        jq --argjson mcp "$MCP_CONFIG" '.mcpServers["oss-120b-pm"] = $mcp' "$CURSOR_CONFIG" > "$CURSOR_CONFIG.tmp" && mv "$CURSOR_CONFIG.tmp" "$CURSOR_CONFIG"
        echo -e "${GREEN}✓ Cursor configuration updated${NC}"
    fi
else
    # Create new Cursor config
    echo -e "${BLUE}Creating Cursor configuration...${NC}"
    echo "{\"mcpServers\": {\"oss-120b-pm\": $MCP_CONFIG}}" | jq '.' > "$CURSOR_CONFIG"
    echo -e "${GREEN}✓ Cursor configuration created${NC}"
fi

# Create a test script
echo -e "${BLUE}Creating test script...${NC}"
cat > "$SCRIPT_DIR/test-mcp.sh" << 'EOF'
#!/bin/bash
# Test the OSS 120B PM MCP Server

echo "Testing OSS 120B PM MCP Server..."
cd "$(dirname "$0")"

# Start the server and capture the output
timeout 5s npm run dev 2>&1 | grep -E "(Starting|running|loaded)" && echo "✓ Server starts successfully" || echo "✗ Server failed to start"

# Check if Ollama is accessible
curl -s http://localhost:11434/api/tags > /dev/null 2>&1 && echo "✓ Ollama is accessible" || echo "✗ Ollama is not accessible"

# Check if the model is available
ollama list 2>/dev/null | grep -q "gpt-oss:120b" && echo "✓ OSS 120B model is available" || echo "✗ OSS 120B model not found"

echo "Test complete!"
EOF

chmod +x "$SCRIPT_DIR/test-mcp.sh"

echo -e "${GREEN}✅ Setup complete!${NC}"
echo ""
echo "📝 Next steps:"
echo "1. Restart Claude Code or Cursor to load the new MCP server"
echo "2. Use the OSS 120B PM tools in your conversations:"
echo "   - analyze_project: Analyze GitHub repositories"
echo "   - sync_projects: Sync between GitHub, Notion, and Motion"
echo "   - detect_patterns: Find workflow optimization opportunities"
echo "   - query_pm: Natural language project management queries"
echo ""
echo "💡 To test the server: $SCRIPT_DIR/test-mcp.sh"
echo "📚 Documentation: $SCRIPT_DIR/docs/USAGE_GUIDE.md"