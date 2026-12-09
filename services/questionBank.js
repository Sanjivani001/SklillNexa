const Q = (skill, difficulty, id, prompt, options, answer, explanation) => ({
  id, skill, difficulty, prompt, options, answer, explanation
});

const bank = {
  JavaScript: [
    Q('JavaScript','beginner','js-b1','Which keyword declares a block-scoped variable?', ['var','let','function','constantly'],1,'let declares a variable limited to the current block.'),
    Q('JavaScript','intermediate','js-i1','What does Array.map() return?', ['A boolean','A new array','A promise','The original array'],1,'map creates a new array by transforming each element.'),
    Q('JavaScript','advanced','js-a1','Which concept describes one function retaining access to an outer scope?', ['Hoisting','Closure','Mutation','Polymorphism'],1,'A closure preserves access to lexical variables after the outer function returns.')
  ],
  Python: [
    Q('Python','beginner','py-b1','Which syntax starts a Python list?', ['( )','{ }','[ ]','< >'],2,'Square brackets create list literals.'),
    Q('Python','intermediate','py-i1','What does len(items) return?', ['Item value','Number of items','Last index','Memory address'],1,'len returns the collection size.'),
    Q('Python','advanced','py-a1','Which construct creates a lazily evaluated sequence of values?', ['Generator','Tuple','Set','Class'],0,'A generator yields values on demand.')
  ],
  Java: [
    Q('Java','beginner','java-b1','Which keyword creates a Java class instance?', ['class','this','new','static'],2,'new allocates an object and invokes a constructor.'),
    Q('Java','intermediate','java-i1','What does an interface primarily define?', ['Database records','A contract of methods','Runtime memory','A loop'],1,'Interfaces declare method contracts implementations must provide.'),
    Q('Java','advanced','java-a1','Which collection keeps unique elements?', ['ArrayList','LinkedList','HashSet','String'],2,'HashSet stores each element according to set uniqueness.')
  ],
  HTML: [
    Q('HTML','beginner','html-b1','Which element represents the main page heading?', ['<header>','<h1>','<title>','<main>'],1,'h1 defines the top-level heading of page content.'),
    Q('HTML','intermediate','html-i1','Which attribute provides alternative text for an image?', ['href','alt','src','title'],1,'The alt attribute describes an image when it cannot be displayed.'),
    Q('HTML','advanced','html-a1','Which element represents a self-contained article?', ['article','section','aside','div'],0,'The article element represents independently distributable content.')
  ],
  CSS: [
    Q('CSS','beginner','css-b1','Which property controls text color?', ['font','color','text','paint'],1,'The color property sets foreground text color.'),
    Q('CSS','intermediate','css-i1','Which layout is best for two-dimensional rows and columns?', ['Float','Flexbox','Grid','Inline'],2,'CSS Grid lays out items across rows and columns.'),
    Q('CSS','advanced','css-a1','Which rule applies styles based on a screen condition?', ['@import','@font-face','@media','@keyframes'],2,'@media applies a block of styles when media conditions match.')
  ],
  'Node.js': [
    Q('Node.js','beginner','node-b1','What runtime hosts Node.js applications?', ['Browser only','JavaScript runtime','SQL server','Virtual machine only'],1,'Node.js provides a server-side JavaScript runtime.'),
    Q('Node.js','intermediate','node-i1','Which module loads built-in Node functionality?', ['require','style','html','mongo'],0,'require loads CommonJS modules; ES imports may also be used.'),
    Q('Node.js','advanced','node-a1','Which Node API is commonly used for environment variables?', ['process.env','window.env','document.env','global.env'],0,'Node exposes process.env for environment variables.')
  ],
  'Express.js': [
    Q('Express.js','beginner','express-b1','What does Express.js primarily build?', ['Web servers','Images','Spreadsheets','Operating systems'],0,'Express is a Node.js web application framework.'),
    Q('Express.js','intermediate','express-i1','What is middleware?', ['A database only','A function in the request pipeline','A stylesheet','A frontend router'],1,'Middleware runs in the HTTP request and response pipeline.'),
    Q('Express.js','advanced','express-a1','What does express.Router() provide?', ['Modular route handlers','Binary parsing','A template engine','MongoDB replication'],0,'Router creates modular route groups.')
  ],
  MongoDB: [
    Q('MongoDB','beginner','mongo-b1','What is a MongoDB document similar to?', ['A binary table','JSON-like object','A CSS rule','A function'],1,'Documents store BSON fields in JSON-like structures.'),
    Q('MongoDB','intermediate','mongo-i1','Which Mongoose concept validates and models data?', ['Schema','Selector','Middleware only','Aggregation only'],0,'A Mongoose schema defines structure and validation.'),
    Q('MongoDB','advanced','mongo-a1','Which operation combines and transforms pipeline stages?', ['findOne','aggregate','insertOne','countDocuments'],1,'aggregate processes documents through pipeline stages.')
  ],
  'SQL fundamentals': [
    Q('SQL fundamentals','beginner','sql-b1','Which SQL keyword reads rows?', ['INSERT','DELETE','SELECT','UPDATE'],2,'SELECT retrieves data from tables.'),
    Q('SQL fundamentals','intermediate','sql-i1','Which clause filters rows after grouping?', ['WHERE','HAVING','ORDER BY','LIMIT'],1,'HAVING filters grouped results; WHERE filters before grouping.'),
    Q('SQL fundamentals','advanced','sql-a1','Which join returns matching rows from both tables only?', ['Left join','Right join','Inner join','Cross join'],2,'An inner join returns rows with matches in both tables.')
  ],
  'React fundamentals': [
    Q('React fundamentals','beginner','react-b1','What describes a React component?', ['Reusable UI function or class','Database table','CSS selector','HTTP header'],0,'Components are reusable units that describe UI.'),
    Q('React fundamentals','intermediate','react-i1','Which hook manages local component state?', ['useEffect','useState','useMemo','useRef'],1,'useState stores state and provides a setter.'),
    Q('React fundamentals','advanced','react-a1','What can an effect hook synchronize?', ['External side effects','Only static HTML','CSS variables','Database passwords'],0,'useEffect synchronizes React with external systems or side effects.')
  ],
  'Data Structures and Algorithms': [
    Q('Data Structures and Algorithms','beginner','dsa-b1','Which structure follows first-in, first-out behavior?', ['Stack','Queue','Tree','Graph'],1,'A queue removes items in insertion order.'),
    Q('Data Structures and Algorithms','intermediate','dsa-i1','What is the average lookup complexity of a hash table?', ['O(1)','O(n)','O(log n)','O(n log n)'],0,'Hash table average lookup is constant time, O(1).'),
    Q('Data Structures and Algorithms','advanced','dsa-a1','Which traversal visits a binary tree left, right, then root?', ['Preorder','Inorder','Postorder','Level order'],2,'Postorder visits left subtree, right subtree, then root.')
  ],
  'communication skills': [
    Q('communication skills','beginner','comm-b1','What improves clarity in a status update?', ['Unrelated detail','Specific facts and next steps','All raw logs','Silence'],1,'Specific outcomes and next steps make updates useful.'),
    Q('communication skills','intermediate','comm-i1','What is active listening?', ['Waiting to speak','Restating and confirming understanding','Changing the topic','Only taking notes'],1,'Active listening confirms meaning and intent.'),
    Q('communication skills','advanced','comm-a1','How should a team communicate conflict constructively?', ['Use blame','Describe observed behavior and impact','Avoid all disagreement','Share private messages'],1,'Factual, impact-focused language enables constructive resolution.')
  ]
};

const canonicalSkills = Object.keys(bank);
const getQuestionSet = (skill, difficulty, limit = 5, random = Math.random) => {
  const questions = [...new Map((bank[skill] || []).filter((q) => q.difficulty === difficulty).map((q) => [q.id, q])).values()];
  for (let i = questions.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  return questions.slice(0, Math.max(0, limit));
};

module.exports = { bank, canonicalSkills, getQuestionSet };
